import { createServiceClient } from "../lib/supabase/service"
import { MS_PER_DAY, kolkataISOWeek } from "../lib/calc/time"
import { FORECAST_CONFIG, UPSERT_CHUNK_SIZE } from "../lib/calc/config"
import { chunk } from "../lib/ingest/clean"

/**
 * Weekly forecast recompute.
 * For each (mandi, crop, ISO week w): collect every historical day in week w,
 * compute the price change to the same mandi's price 28 days later (nearest
 * available within ±3 days), take P10/P50/P90 percentiles. Store with
 * years_of_data. Fewer than 20 samples → skip.
 */

type Supabase = ReturnType<typeof createServiceClient>

export interface PriceRow {
  mandi_id: string
  crop_id: string
  price_date: string // YYYY-MM-DD, IST calendar date
  modal_price: number
}

export interface ChangeSample {
  originDate: string
  targetDate: string // date of the matched future price
  isoWeek: number
  change: number // fractional change over the horizon
}

const PAGE_SIZE = 1000 // PostgREST default max rows per request

/**
 * Load every price row. PostgREST caps a select at 1000 rows, so page with
 * .range() ordered by the primary key until a short page comes back.
 */
export async function fetchAllPrices(supabase: Supabase): Promise<PriceRow[]> {
  const all: PriceRow[] = []
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from("prices")
      .select("mandi_id, crop_id, price_date, modal_price")
      .order("mandi_id")
      .order("crop_id")
      .order("price_date")
      .range(from, from + PAGE_SIZE - 1)
    if (error) throw error
    const page = data ?? []
    all.push(...page)
    if (page.length < PAGE_SIZE) break
  }
  return all
}

/** Add whole days to a YYYY-MM-DD calendar date. */
export function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split("-").map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

/** ISO week of an IST calendar date (YYYY-MM-DD). */
export function isoWeekOf(dateStr: string): number {
  return kolkataISOWeek(new Date(`${dateStr}T12:00:00+05:30`))
}

/** Search order for the nearest available date: 0, -1, +1, -2, +2, ... */
export function nearestOffsets(windowDays: number): number[] {
  const out = [0]
  for (let k = 1; k <= windowDays; k++) out.push(-k, k)
  return out
}

/**
 * Every origin day of one (mandi, crop) series paired with the price
 * HORIZON_DAYS later (nearest within ±NEAREST_WINDOW_DAYS).
 */
export function changeSamples(
  rows: { price_date: string; modal_price: number }[]
): ChangeSample[] {
  const dateToPrice = new Map<string, number>()
  for (const r of rows) dateToPrice.set(r.price_date, r.modal_price)
  const offsets = nearestOffsets(FORECAST_CONFIG.NEAREST_WINDOW_DAYS)

  const samples: ChangeSample[] = []
  for (const r of rows) {
    if (!(r.modal_price > 0)) continue
    const target = addDays(r.price_date, FORECAST_CONFIG.HORIZON_DAYS)
    let actual: number | null = null
    let targetDate = ""
    for (const off of offsets) {
      const candidate = addDays(target, off)
      const p = dateToPrice.get(candidate)
      if (p !== undefined) {
        actual = p
        targetDate = candidate
        break
      }
    }
    if (actual === null) continue
    samples.push({
      originDate: r.price_date,
      targetDate,
      isoWeek: isoWeekOf(r.price_date),
      change: (actual - r.modal_price) / r.modal_price,
    })
  }
  return samples
}

/** Group rows by `${mandi_id}|${crop_id}`. */
export function groupByMandiCrop(prices: PriceRow[]): Map<string, PriceRow[]> {
  const groups = new Map<string, PriceRow[]>()
  for (const p of prices) {
    const key = `${p.mandi_id}|${p.crop_id}`
    let g = groups.get(key)
    if (!g) {
      g = []
      groups.set(key, g)
    }
    g.push(p)
  }
  return groups
}

export function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0
  if (sorted.length === 1) return sorted[0]
  const idx = (p / 100) * (sorted.length - 1)
  const lower = Math.floor(idx)
  const upper = Math.ceil(idx)
  const frac = idx - lower
  return sorted[lower] + (sorted[upper] - sorted[lower]) * frac
}

/** P10/P50/P90 of changes, or null when there are too few samples. */
export function bandFromChanges(
  changes: number[]
): { r10: number; r50: number; r90: number } | null {
  if (changes.length < FORECAST_CONFIG.MIN_SAMPLES) return null
  const sorted = [...changes].sort((a, b) => a - b)
  return {
    r10: percentile(sorted, 10),
    r50: percentile(sorted, 50),
    r90: percentile(sorted, 90),
  }
}

export async function computeForecasts({
  supabase,
  log = console.log,
}: {
  supabase: Supabase
  log?: (msg: string) => void
}): Promise<{ computed: number; skipped: number }> {
  let computed = 0
  let skipped = 0

  const prices = await fetchAllPrices(supabase)
  log(`Loaded ${prices.length} price rows`)

  const upserts: {
    mandi_id: string
    crop_id: string
    iso_week: number
    horizon_weeks: number
    r10: number
    r50: number
    r90: number
    years_of_data: number
  }[] = []

  for (const [key, rows] of groupByMandiCrop(prices)) {
    const [mandiId, cropId] = key.split("|")

    let minT = Infinity
    let maxT = -Infinity
    for (const r of rows) {
      const t = Date.parse(`${r.price_date}T00:00:00Z`)
      if (t < minT) minT = t
      if (t > maxT) maxT = t
    }
    const yearsOfData = Math.max(1, Math.round((maxT - minT) / (365.25 * MS_PER_DAY)))

    const byWeek = new Map<number, number[]>()
    for (const s of changeSamples(rows)) {
      let g = byWeek.get(s.isoWeek)
      if (!g) {
        g = []
        byWeek.set(s.isoWeek, g)
      }
      g.push(s.change)
    }

    for (const [isoWeek, changes] of byWeek) {
      const band = bandFromChanges(changes)
      if (!band) {
        skipped++
        continue
      }
      upserts.push({
        mandi_id: mandiId,
        crop_id: cropId,
        iso_week: isoWeek,
        horizon_weeks: FORECAST_CONFIG.HORIZON_WEEKS,
        ...band,
        years_of_data: yearsOfData,
      })
    }
  }

  for (const batch of chunk(upserts, UPSERT_CHUNK_SIZE)) {
    const { error } = await supabase
      .from("forecasts")
      .upsert(batch, { onConflict: "mandi_id,crop_id,iso_week,horizon_weeks" })
    if (error) {
      log(`Forecast batch upsert failed (${batch.length} rows): ${error.message}`)
      skipped += batch.length
      continue
    }
    computed += batch.length
  }

  log(`Forecasts complete: computed=${computed} skipped=${skipped}`)
  if (upserts.length > 0 && computed === 0) {
    throw new Error("every forecast upsert failed")
  }
  return { computed, skipped }
}

if (require.main === module) {
  const supabase = createServiceClient()
  computeForecasts({ supabase }).catch((err) => {
    console.error("Forecasts failed:", err.message)
    process.exit(1)
  })
}
