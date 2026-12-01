import { createServiceClient } from "../lib/supabase/service"
import { UPSERT_CHUNK_SIZE } from "../lib/calc/config"
import { chunk, cleanPriceFields, dedupePriceRows } from "../lib/ingest/clean"

/**
 * Daily mandi price ingestion from data.gov.in.
 * Fetches current daily prices for target state/districts/crops, cleans,
 * and upserts into `prices`. Idempotent: rerun inserts nothing new.
 *
 * No random data is inserted. Only real data.gov.in rows are upserted.
 * Unknown markets are logged (masked) and skipped.
 */

const DATA_GOV_BASE = "https://api.data.gov.in/resource"

interface DataGovRow {
  state: string
  district: string
  market: string
  commodity: string
  variety: string
  grade: string
  arrival_date: string // dd/mm/yyyy
  min_price: string | number
  max_price: string | number
  modal_price: string | number
}

const FETCH_TIMEOUT_MS = 30_000
const FETCH_RETRIES = 3
const FETCH_BACKOFF_MS = 2_000

type PriceUpsert = {
  mandi_id: string
  crop_id: string
  price_date: string
  min_price: number
  max_price: number
  modal_price: number
  source: string
}

/**
 * GET JSON with a 30 s timeout and up to 3 retries (exponential backoff).
 * Throws after the last retry so the workflow fails visibly.
 * The URL carries the API key, so it is never logged.
 */
async function fetchJsonWithRetry(
  url: string,
  label: string,
  log: (msg: string) => void
): Promise<{ records?: DataGovRow[] }> {
  let lastErr: unknown
  for (let attempt = 0; attempt <= FETCH_RETRIES; attempt++) {
    if (attempt > 0) {
      const waitMs = FETCH_BACKOFF_MS * 2 ** (attempt - 1)
      log(`Retrying ${label} in ${waitMs} ms (attempt ${attempt + 1}/${FETCH_RETRIES + 1})`)
      await new Promise((r) => setTimeout(r, waitMs))
    }
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) })
      if (!res.ok) {
        lastErr = new Error(`HTTP ${res.status}`)
        log(`data.gov.in fetch failed for ${label}: ${res.status}`)
        continue
      }
      return (await res.json()) as { records?: DataGovRow[] }
    } catch (err) {
      lastErr = err
      log(`data.gov.in fetch error for ${label}: ${(err as Error).message}`)
    }
  }
  throw new Error(
    `data.gov.in fetch failed for ${label} after ${FETCH_RETRIES + 1} attempts: ${(lastErr as Error)?.message}`
  )
}

export async function ingestPrices({
  apiKey,
  resourceId,
  state,
  districts,
  supabase,
  log = console.log,
}: {
  apiKey: string
  resourceId: string
  state: string
  districts: string[]
  supabase: ReturnType<typeof createServiceClient>
  log?: (msg: string) => void
}): Promise<{
  upserted: number
  skipped: number
  unknownMarkets: string[]
  unknownCommodities: string[]
}> {
  let upserted = 0
  let skipped = 0
  let fetched = 0
  const pending: PriceUpsert[] = []
  const unknownMarkets: string[] = []
  const unknownCommodities: string[] = []

  // Build commodity → crop mapping from DB (crop_aliases)
  const { data: aliases, error: aliasError } = await supabase
    .from("crop_aliases")
    .select("alias, crop_id")
  if (aliasError) throw aliasError
  const aliasMap = new Map<string, string>()
  for (const a of aliases ?? []) {
    aliasMap.set(a.alias.toLowerCase(), a.crop_id)
  }

  // Build market → mandi mapping from DB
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
  if (mandiMap.size === 0) {
    log(
      "No mandis in the database. Prices are matched to mandis by name+district, " +
        "so every row will be skipped. Seed mandis first (npm run seed)."
    )
  }

  for (const district of districts) {
    let offset = 0
    const limit = 1000
    let hasMore = true

    while (hasMore) {
      const url = new URL(`${DATA_GOV_BASE}/${resourceId}`)
      url.searchParams.set("api-key", apiKey)
      url.searchParams.set("format", "json")
      url.searchParams.set("limit", String(limit))
      url.searchParams.set("offset", String(offset))
      url.searchParams.set("filters[state]", state)
      url.searchParams.set("filters[district]", district)

      const json = await fetchJsonWithRetry(url.toString(), `${district} offset ${offset}`, log)
      const rows: DataGovRow[] = json.records ?? []
      if (!rows.length) {
        hasMore = false
        break
      }

      fetched += rows.length
      for (const row of rows) {
        const cropId = aliasMap.get(row.commodity.toLowerCase())
        if (!cropId) {
          // Commodity not mapped in crop_aliases; data.gov.in spellings differ
          // (e.g. "Ragi(Finger Millet)"), so report them instead of dropping silently.
          if (!unknownCommodities.includes(row.commodity)) {
            unknownCommodities.push(row.commodity)
            log(`Unmapped commodity (not in crop_aliases): ${row.commodity}`)
          }
          continue
        }

        const mandiKey = `${row.market.toLowerCase()}|${district.toLowerCase()}`
        const mandi = mandiMap.get(mandiKey)
        if (!mandi) {
          if (!unknownMarkets.includes(row.market)) {
            unknownMarkets.push(row.market)
            log(`Unknown market (not in mandis table): ${row.market} (${district})`)
          }
          continue
        }

        const clean = cleanPriceFields(row)
        if (!clean.ok) {
          log(`Dropped ${row.market} ${row.commodity} ${row.arrival_date}: ${clean.reason}`)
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
          source: "data.gov.in",
        })
      }

      offset += limit
      if (rows.length < limit) hasMore = false
    }
  }

  // One row per (mandi, crop, date). data.gov.in gives no arrivals field,
  // so the first seen row wins (docs/API.md cleaning rules).
  const rowsToUpsert = dedupePriceRows(pending)
  skipped += pending.length - rowsToUpsert.length
  for (const batch of chunk(rowsToUpsert, UPSERT_CHUNK_SIZE)) {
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

  log(
    `Ingestion complete: fetched=${fetched} upserted=${upserted} skipped=${skipped} ` +
      `unknownMarkets=${unknownMarkets.length} unmappedCommodities=${unknownCommodities.length}`
  )
  if (fetched > 0 && upserted === 0) {
    throw new Error(`all ${fetched} fetched rows were dropped or failed to upsert`)
  }
  return { upserted, skipped, unknownMarkets, unknownCommodities }
}

if (require.main === module) {
  const apiKey = process.env.DATA_GOV_API_KEY
  const resourceId = process.env.DATA_GOV_RESOURCE_ID
  const state = process.env.INGEST_STATE
  const districtsRaw = process.env.INGEST_DISTRICTS

  if (!apiKey || !resourceId || !state || !districtsRaw) {
    console.error("Missing required env vars for ingestion")
    process.exit(1)
  }

  const districts = districtsRaw.split(",").map((d) => d.trim())
  const supabase = createServiceClient()

  ingestPrices({ apiKey, resourceId, state, districts, supabase }).catch((err) => {
    console.error("Ingestion failed:", err.message)
    process.exit(1)
  })
}
