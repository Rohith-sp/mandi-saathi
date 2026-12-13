import { createServiceClient } from "../lib/supabase/service"
import fs from "node:fs"
import path from "node:path"
import { UPSERT_CHUNK_SIZE } from "../lib/calc/config"
import {
  chunk,
  cleanPriceFields,
  dedupePriceRows,
  parseArrivals,
  splitCsvLine,
} from "../lib/ingest/clean"

/**
 * Backfill historical mandi prices from AGMARKNET CSV exports.
 * CSVs live in data/backfill/ (gitignored). Each CSV must have columns:
 * market, district, commodity, arrival_date (dd/mm/yyyy), min_price,
 * max_price, modal_price. Optional: arrivals (tonnes; stored in prices.arrivals_tonnes and used to pick
 * one row per mandi/crop/date: highest arrivals wins, else first seen).
 *
 * Uses the same cleaner as ingest-prices.ts. Idempotent: rerun upserts
 * nothing new. No random data is inserted.
 */

const BACKFILL_DIR = path.join(process.cwd(), "data", "backfill")

interface BackfillRow {
  market: string
  district: string
  commodity: string
  arrival_date: string
  min_price: string | number
  max_price: string | number
  modal_price: string | number
}

export async function backfillPrices({
  supabase,
  dir = BACKFILL_DIR,
  log = console.log,
}: {
  supabase: ReturnType<typeof createServiceClient>
  dir?: string
  log?: (msg: string) => void
}): Promise<{ upserted: number; skipped: number; files: string[] }> {
  let upserted = 0
  let skipped = 0
  const files: string[] = []
  const pending: {
    mandi_id: string
    crop_id: string
    price_date: string
    min_price: number
    max_price: number
    modal_price: number
    arrivals: number | null
  }[] = []

  // Load alias map
  const { data: aliases, error: aliasError } = await supabase
    .from("crop_aliases")
    .select("alias, crop_id")
  if (aliasError) throw aliasError
  const aliasMap = new Map<string, string>()
  for (const a of aliases ?? []) {
    aliasMap.set(a.alias.toLowerCase(), a.crop_id)
  }

  // Load mandi map
  const { data: mandis, error: mandiError } = await supabase
    .from("mandis")
    .select("id, name, district")
  if (mandiError) throw mandiError
  const mandiMap = new Map<string, { id: string; district: string }>()
  for (const m of mandis ?? []) {
    mandiMap.set(`${m.name.toLowerCase()}|${m.district.toLowerCase()}`, {
      id: m.id,
      district: m.district,
    })
  }

  if (!fs.existsSync(dir)) {
    log(`Backfill directory not found: ${dir}`)
    return { upserted: 0, skipped: 0, files: [] }
  }

  const csvFiles = fs
    .readdirSync(dir)
    .filter((f) => f.toLowerCase().endsWith(".csv"))
    .sort()

  for (const file of csvFiles) {
    files.push(file)
    const filePath = path.join(dir, file)
    const content = fs.readFileSync(filePath, "utf-8")
    const lines = content.trim().split(/\r?\n/)
    if (lines.length < 2) continue

    const header = splitCsvLine(lines[0]).map((h) => h.trim().replace(/^\uFEFF/, ""))
    const colIndex: Record<string, number> = {}
    header.forEach((h, i) => {
      colIndex[h] = i
    })

    for (let i = 1; i < lines.length; i++) {
      if (lines[i].trim() === "") continue
      const cols = splitCsvLine(lines[i])
      const get = (name: string): string => cols[colIndex[name] ?? -1]?.trim() ?? ""

      const row: BackfillRow = {
        market: get("market"),
        district: get("district"),
        commodity: get("commodity"),
        arrival_date: get("arrival_date"),
        min_price: get("min_price"),
        max_price: get("max_price"),
        modal_price: get("modal_price"),
      }

      const cropId = aliasMap.get(row.commodity.toLowerCase())
      if (!cropId) continue

      const mandiKey = `${row.market.toLowerCase()}|${row.district.toLowerCase()}`
      const mandi = mandiMap.get(mandiKey)
      if (!mandi) {
        log(`Unknown market in backfill: ${row.market} (${row.district})`)
        skipped++
        continue
      }

      const clean = cleanPriceFields(row)
      if (!clean.ok) {
        log(`Dropped ${file} line ${i + 1}: ${clean.reason}`)
        skipped++
        continue
      }

      pending.push({
        mandi_id: mandi.id,
        crop_id: cropId,
        price_date: clean.priceDate,
        min_price: clean.minPriceRsPerQtl,
        max_price: clean.maxPriceRsPerQtl,
        modal_price: clean.modalPriceRsPerQtl,
        arrivals: parseArrivals(get("arrivals")),
      })
    }
  }

  // One row per (mandi, crop, date): highest arrivals, else first seen.
  const deduped = dedupePriceRows(pending)
  skipped += pending.length - deduped.length
  // arrivals_tonnes is written only for rows that carry it, so a CSV without the
  // column never overwrites arrivals loaded earlier with null.
  const rowsToUpsert = deduped.map((r) => ({
    ...(r.arrivals !== null ? { arrivals_tonnes: r.arrivals } : {}),
    mandi_id: r.mandi_id,
    crop_id: r.crop_id,
    price_date: r.price_date,
    min_price: r.min_price,
    max_price: r.max_price,
    modal_price: r.modal_price,
    source: "AGMARKNET",
  }))
  const withArrivals = rowsToUpsert.filter((r) => "arrivals_tonnes" in r)
  const withoutArrivals = rowsToUpsert.filter((r) => !("arrivals_tonnes" in r))
  for (const batch of [...chunk(withArrivals, UPSERT_CHUNK_SIZE), ...chunk(withoutArrivals, UPSERT_CHUNK_SIZE)]) {
    const { error } = await supabase
      .from("prices")
      .upsert(batch, { onConflict: "mandi_id,crop_id,price_date" })
    if (error) {
      log(`Price batch upsert failed (${batch.length} rows): ${error.message}`)
      skipped += batch.length
      continue
    }
    upserted += batch.length
  }

  log(`Backfill complete: upserted=${upserted} skipped=${skipped} files=${files.length}`)
  return { upserted, skipped, files }
}

if (require.main === module) {
  const supabase = createServiceClient()
  backfillPrices({ supabase }).catch((err) => {
    console.error("Backfill failed:", err.message)
    process.exit(1)
  })
}
