import { createServiceClient } from "../lib/supabase/service"
import { CALC_CONFIG, CROPS, UPSERT_CHUNK_SIZE } from "../lib/calc/config"
import { kolkataDate, MS_PER_DAY } from "../lib/calc/time"
import { normalizeName } from "../lib/geo/places"
import { chunk, cleanPriceFields, dedupePriceRows, type RawPriceFields } from "../lib/ingest/clean"
import { DATA_GOV_HISTORY_RESOURCE_ID } from "../lib/ingest/source"
import {
  emptyDropped,
  mergeRun,
  summarizeIngest,
  type CropRunCounts,
  type DroppedCounts,
} from "../lib/ingest/summary"

/**
 * Daily mandi price ingestion from data.gov.in.
 * Fetches current daily prices for target state/districts/crops, cleans,
 * and upserts into `prices`. Idempotent: rerun inserts nothing new.
 *
 * No random data is inserted. Only real data.gov.in rows are upserted.
 * Unknown markets are logged (masked) and skipped.
 */

const DATA_GOV_BASE = "https://api.data.gov.in/resource"

interface DataGovRow extends RawPriceFields {
  market: string
  commodity: string
}

interface HistoryRow {
  Market: string
  Commodity: string
  Arrival_Date: string
  Min_Price: string | number
  Max_Price: string | number
  Modal_Price: string | number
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
async function fetchJsonWithRetry<Row>(
  url: string,
  label: string,
  log: (msg: string) => void
): Promise<{ records?: Row[] }> {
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
      return (await res.json()) as { records?: Row[] }
    } catch {
      lastErr = new Error("network or JSON error")
      log(`data.gov.in fetch error for ${label}`)
    }
  }
  throw new Error(
    `data.gov.in fetch failed for ${label} after ${FETCH_RETRIES + 1} attempts: ${(lastErr as Error)?.message}`
  )
}

export async function ingestPrices({
  apiKey,
  resourceId,
  historyResourceId = DATA_GOV_HISTORY_RESOURCE_ID,
  state,
  districts,
  supabase,
  today = new Date(),
  log = console.log,
}: {
  apiKey: string
  resourceId: string
  historyResourceId?: string
  state: string
  districts: string[]
  supabase: ReturnType<typeof createServiceClient>
  today?: Date
  log?: (msg: string) => void
}): Promise<{
  upserted: number
  skipped: number
  unknownMarkets: string[]
  unknownCommodities: string[]
  dropped: DroppedCounts
  perCrop: Record<string, CropRunCounts>
}> {
  const dropped = emptyDropped()
  const perCrop: Record<string, CropRunCounts> = {}
  const cropCounts = (id: string) => (perCrop[id] ??= { sourceRows: 0, accepted: 0 })
  let upserted = 0
  let skipped = 0
  let fetched = 0
  const pending: PriceUpsert[] = []
  const history: PriceUpsert[] = []
  const failures: string[] = []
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
  const mandiMap = new Map<string, string>()
  const normalizedMandis = new Map<string, string | null>()
  for (const m of mandis ?? []) {
    const district = m.district.toLowerCase()
    mandiMap.set(`${m.name.toLowerCase()}|${district}`, m.id)
    const normalized = `${normalizeName(m.name)}|${district}`
    normalizedMandis.set(normalized, normalizedMandis.has(normalized) ? null : m.id)
  }
  if (mandiMap.size === 0) {
    log(
      "No mandis in the database. Prices are matched to mandis by name+district, " +
        "so every row will be skipped. Seed mandis first (npm run seed)."
    )
  }

  const newestDate = kolkataDate(today)
  const oldestDate = kolkataDate(new Date(today.getTime() - CALC_CONFIG.PRICE_STALE_DAYS * MS_PER_DAY))

  function collect(rows: DataGovRow[], district: string, historical: boolean) {
    fetched += rows.length
    for (const row of rows) {
      const cropId = aliasMap.get(row.commodity.trim().toLowerCase())
      if (!cropId) {
        dropped.unmappedCommodity++
        // Commodity not mapped in crop_aliases; data.gov.in spellings differ
        // (e.g. "Ragi(Finger Millet)"), so report them instead of dropping silently.
        if (!unknownCommodities.includes(row.commodity)) {
          unknownCommodities.push(row.commodity)
          log(`Unmapped commodity (not in crop_aliases): ${row.commodity}`)
        }
        continue
      }

      const mandiKey = `${row.market.trim().toLowerCase()}|${district.toLowerCase()}`
      const normalizedKey = `${normalizeName(row.market)}|${district.toLowerCase()}`
      const mandiId = mandiMap.get(mandiKey) ?? (historical ? normalizedMandis.get(normalizedKey) : undefined)
      cropCounts(cropId).sourceRows++
      if (!mandiId) {
        dropped.unknownMarket++
        if (!unknownMarkets.includes(row.market)) {
          unknownMarkets.push(row.market)
          log(`Unknown market (not in mandis table): ${row.market} (${district})`)
        }
        continue
      }

      const clean = cleanPriceFields(row)
      if (!clean.ok) {
        log(`Dropped ${row.market} ${row.commodity} ${row.arrival_date}: ${clean.reason}`)
        dropped.invalidPriceOrDate++
        skipped++
        continue
      }

      if (historical && (clean.priceDate < oldestDate || clean.priceDate > newestDate)) {
        skipped++
        continue
      }

      cropCounts(cropId).accepted++
      const destination = historical ? history : pending
      destination.push({
        mandi_id: mandiId,
        crop_id: cropId,
        price_date: clean.priceDate,
        min_price: clean.minPriceRsPerQtl,
        max_price: clean.maxPriceRsPerQtl,
        modal_price: clean.modalPriceRsPerQtl,
        source: historical ? "data.gov.in/history" : "data.gov.in",
      })
    }
  }

  async function fetchPages<Row>(
    id: string,
    filters: Record<string, string>,
    label: string,
    limit: number,
    collectPage: (rows: Row[]) => void
  ) {
    const url = new URL(`${DATA_GOV_BASE}/${id}`)
    url.searchParams.set("api-key", apiKey)
    url.searchParams.set("format", "json")
    url.searchParams.set("limit", String(limit))
    for (const [field, value] of Object.entries(filters)) {
      url.searchParams.set(`filters[${field}]`, value)
    }
    try {
      for (let offset = 0; ; offset += limit) {
        url.searchParams.set("offset", String(offset))
        const { records = [] } = await fetchJsonWithRetry<Row>(url.toString(), `${label} offset ${offset}`, log)
        collectPage(records)
        if (records.length < limit) break
      }
    } catch {
      failures.push(label)
    }
  }

  for (const district of districts) {
    await fetchPages<DataGovRow>(resourceId, { state, district }, `daily ${district}`, 100,
      (rows) => collect(rows, district, false))

    for (let daysAgo = 0; daysAgo <= CALC_CONFIG.PRICE_STALE_DAYS; daysAgo++) {
      const isoDate = kolkataDate(new Date(today.getTime() - daysAgo * MS_PER_DAY))
      const [year, month, day] = isoDate.split("-")
      const date = `${day}/${month}/${year}`
      await fetchPages<HistoryRow>(historyResourceId, { State: state, District: district, Arrival_Date: date },
        `history ${district} ${date}`, 100, (rows) => collect(rows.map((row) => ({
          market: row.Market,
          commodity: row.Commodity,
          arrival_date: row.Arrival_Date,
          min_price: row.Min_Price,
          max_price: row.Max_Price,
          modal_price: row.Modal_Price,
        })), district, true))
    }
  }

  // One row per (mandi, crop, date). data.gov.in gives no arrivals field,
  // so the first seen row wins (docs/API.md cleaning rules).
  async function upsertRows(rows: PriceUpsert[], historical: boolean) {
    const unique = dedupePriceRows(rows)
    dropped.duplicates += rows.length - unique.length
    skipped += rows.length - unique.length
    for (const batch of chunk(unique, UPSERT_CHUNK_SIZE)) {
      const { error, count } = await supabase
        .from("prices")
        .upsert(batch, { onConflict: "mandi_id,crop_id,price_date", ignoreDuplicates: historical, count: "exact" })
      if (error) {
        log(`Price batch upsert failed (${batch.length} rows): ${error.message}`)
        skipped += batch.length
        failures.push(historical ? "history write" : "daily write")
        continue
      }
      upserted += count ?? batch.length
    }
  }
  await upsertRows(pending, false)
  await upsertRows(history, true)

  log(
    `Ingestion complete: fetched=${fetched} upserted=${upserted} skipped=${skipped} ` +
      `unknownMarkets=${unknownMarkets.length} unmappedCommodities=${unknownCommodities.length}`
  )
  if (failures.length) throw new Error(`Incomplete ingestion: ${[...new Set(failures)].join(", ")}`)
  if (fetched > 0 && pending.length + history.length === 0) {
    throw new Error(`all ${fetched} fetched rows were dropped or failed to upsert`)
  }
  return { upserted, skipped, unknownMarkets, unknownCommodities, dropped, perCrop }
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

  // Entries are "District" (in INGEST_STATE) or "State/District" for other states.
  const byState = new Map<string, string[]>()
  for (const entry of districtsRaw.split(",").map((d) => d.trim()).filter(Boolean)) {
    const [st, dist] = entry.includes("/") ? entry.split("/").map((p) => p.trim()) : [state, entry]
    byState.set(st, [...(byState.get(st) ?? []), dist])
  }
  const supabase = createServiceClient()

  const historyResourceId = process.env.DATA_GOV_HISTORY_RESOURCE_ID || undefined
  ;(async () => {
    let total = { dropped: emptyDropped(), perCrop: {} as Record<string, CropRunCounts> }
    let failure: unknown
    for (const [st, districts] of byState) {
      try {
        const r = await ingestPrices({ apiKey, resourceId, historyResourceId, state: st, districts, supabase })
        total = mergeRun(total, r)
      } catch (err) {
        failure ??= err
      }
    }
    // Summary prints even after a failure, so the log shows what was written.
    const activeCropIds = Object.keys(CROPS).filter((id) => CROPS[id].active)
    const since = kolkataDate(new Date(Date.now() - 30 * MS_PER_DAY))
    const withHistory = new Set<string>()
    for (const id of activeCropIds) {
      const { count } = await supabase
        .from("prices")
        .select("crop_id", { count: "exact", head: true })
        .eq("crop_id", id)
        .gte("price_date", since)
      if ((count ?? 0) > 0) withHistory.add(id)
    }
    const { lines, emptyCrops } = summarizeIngest({
      activeCropIds,
      perCrop: total.perCrop,
      dropped: total.dropped,
      cropsWithRecentHistory: withHistory,
    })
    for (const line of lines) console.log(line)
    if (failure) throw failure
    if (emptyCrops.length) throw new Error(`no source rows for in-season crops: ${emptyCrops.join(", ")}`)
  })().catch((err) => {
    console.error("Ingestion failed:", err.message)
    process.exit(1)
  })
}
