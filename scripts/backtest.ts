import { createServiceClient } from "../lib/supabase/service"
import { RAIN_ANOMALY_WINDOW_DAYS, median, trailingRainMm } from "../lib/ingest/weather"
import {
  bandFromChanges,
  changeSamples,
  fetchAllPrices,
  groupByMandiCrop,
  isoWeekOf,
  type ChangeSample,
} from "./compute-forecasts"

/**
 * Held-out backtest of forecast coverage (docs/ARCHITECTURE.md §3.2).
 *
 * Test year Y = the latest calendar year that has change samples, or
 * BACKTEST_YEAR if set. For each (mandi, crop, ISO week), P10/P90 are built
 * only from samples whose origin AND 28-day target both fall before Jan 1 of
 * Y (no leakage). Each sample whose origin day is in Y is then scored:
 * inside if its actual change lies in [r10, r90]. Prints coverage.
 * Target: 70–90%.
 */

type Supabase = ReturnType<typeof createServiceClient>

export function scoreHeldOut(
  seriesSamples: ChangeSample[][],
  testYear: number
): { total: number; inside: number; noBand: number } {
  const testStart = `${testYear}-01-01`
  const testEnd = `${testYear + 1}-01-01`
  let total = 0
  let inside = 0
  let noBand = 0

  for (const samples of seriesSamples) {
    const trainByWeek = new Map<number, number[]>()
    for (const s of samples) {
      // Origin before the test year and the horizon (+ window) also before it.
      if (s.originDate >= testStart || s.targetDate >= testStart) continue
      let g = trainByWeek.get(s.isoWeek)
      if (!g) {
        g = []
        trainByWeek.set(s.isoWeek, g)
      }
      g.push(s.change)
    }

    const bands = new Map<number, ReturnType<typeof bandFromChanges>>()
    for (const s of samples) {
      if (s.originDate < testStart || s.originDate >= testEnd) continue
      if (!bands.has(s.isoWeek)) {
        bands.set(s.isoWeek, bandFromChanges(trainByWeek.get(s.isoWeek) ?? []))
      }
      const band = bands.get(s.isoWeek)
      if (!band) {
        noBand++
        continue
      }
      total++
      if (s.change >= band.r10 && s.change <= band.r90) inside++
    }
  }
  return { total, inside, noBand }
}

export interface RainSplitResult {
  pairs: number
  baseInside: number
  splitInside: number
  baseWidth: number // mean (r90 - r10)
  splitWidth: number
}

/**
 * Same held-out protocol as scoreHeldOut, but each (series, ISO week) band is also built
 * per rain class: "wet" when the trailing 14-day rain at the origin day is above the
 * district's median for that ISO week (median from training years only), else "dry".
 * Only test samples that have BOTH a split band and an unsplit band are scored, so the
 * two coverages are compared on identical samples. No ML: just a conditional percentile.
 */
export function scoreRainSplit(
  series: { district: string; samples: ChangeSample[] }[],
  rainByDistrict: Map<string, Map<string, number>>,
  testYear: number
): RainSplitResult {
  const testStart = `${testYear}-01-01`
  const testEnd = `${testYear + 1}-01-01`
  // Climatology: median trailing-14d rain per (district, ISO week) over training days.
  const clim = new Map<string, number>()
  for (const [district, rain] of rainByDistrict) {
    const byWeek = new Map<number, number[]>()
    for (const date of rain.keys()) {
      if (date >= testStart) continue
      const r = trailingRainMm(rain, date, RAIN_ANOMALY_WINDOW_DAYS)
      if (r === null) continue
      const w = isoWeekOf(date)
      const g = byWeek.get(w) ?? []
      g.push(r)
      byWeek.set(w, g)
    }
    for (const [w, xs] of byWeek) clim.set(`${district}|${w}`, median(xs))
  }
  const res: RainSplitResult = { pairs: 0, baseInside: 0, splitInside: 0, baseWidth: 0, splitWidth: 0 }
  for (const { district, samples } of series) {
    const rain = rainByDistrict.get(district)
    if (!rain) continue
    const cls = (s: ChangeSample): "wet" | "dry" | null => {
      const r = trailingRainMm(rain, s.originDate, RAIN_ANOMALY_WINDOW_DAYS)
      const m = clim.get(`${district}|${s.isoWeek}`)
      if (r === null || m === undefined) return null
      return r > m ? "wet" : "dry"
    }
    const base = new Map<number, number[]>()
    const split = new Map<string, number[]>()
    for (const s of samples) {
      if (s.originDate >= testStart || s.targetDate >= testStart) continue
      ;(base.get(s.isoWeek) ?? base.set(s.isoWeek, []).get(s.isoWeek)!).push(s.change)
      const c = cls(s)
      if (c) (split.get(`${s.isoWeek}|${c}`) ?? split.set(`${s.isoWeek}|${c}`, []).get(`${s.isoWeek}|${c}`)!).push(s.change)
    }
    for (const s of samples) {
      if (s.originDate < testStart || s.originDate >= testEnd) continue
      const c = cls(s)
      if (!c) continue
      const b = bandFromChanges(base.get(s.isoWeek) ?? [])
      const sb = bandFromChanges(split.get(`${s.isoWeek}|${c}`) ?? [])
      if (!b || !sb) continue
      res.pairs++
      if (s.change >= b.r10 && s.change <= b.r90) res.baseInside++
      if (s.change >= sb.r10 && s.change <= sb.r90) res.splitInside++
      res.baseWidth += b.r90 - b.r10
      res.splitWidth += sb.r90 - sb.r10
    }
  }
  if (res.pairs > 0) {
    res.baseWidth /= res.pairs
    res.splitWidth /= res.pairs
  }
  return res
}

async function loadRain(supabase: Supabase): Promise<Map<string, Map<string, number>>> {
  const out = new Map<string, Map<string, number>>()
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("weather_daily")
      .select("district, date, rain_mm")
      .eq("is_forecast", false)
      .order("district")
      .order("date")
      .range(from, from + 999)
    if (error) throw error
    for (const r of data ?? []) {
      if (r.rain_mm === null) continue
      const m = out.get(r.district) ?? new Map<string, number>()
      m.set(r.date, Number(r.rain_mm))
      out.set(r.district, m)
    }
    if ((data ?? []).length < 1000) break
  }
  return out
}

export async function runBacktest({
  supabase,
  testYear,
  log = console.log,
}: {
  supabase: Supabase
  testYear?: number
  log?: (msg: string) => void
}): Promise<{ coverage: number; total: number; inside: number; testYear: number | null }> {
  const prices = await fetchAllPrices(supabase)

  // Key series by mandi AND crop so crops at one mandi never mix.
  const seriesSamples = [...groupByMandiCrop(prices).values()].map((rows) =>
    changeSamples(rows)
  )

  let year = testYear ?? null
  if (year === null) {
    for (const samples of seriesSamples) {
      for (const s of samples) {
        const y = Number(s.originDate.slice(0, 4))
        if (year === null || y > year) year = y
      }
    }
  }
  if (year === null) {
    log("Backtest: no change samples in price history; nothing to score")
    return { coverage: 0, total: 0, inside: 0, testYear: null }
  }

  // Rain split (T4.5): same held-out year, same samples, with and without the rain class.
  try {
    const { data: mandiRows, error } = await supabase.from("mandis").select("id, district")
    if (error) throw error
    const districtOf = new Map((mandiRows ?? []).map((m) => [m.id, m.district]))
    const rain = await loadRain(supabase)
    const groups = [...groupByMandiCrop(prices).entries()].map(([key, rows]) => ({
      district: districtOf.get(key.split("|")[0]) ?? "",
      samples: changeSamples(rows),
    }))
    const r = scoreRainSplit(groups, rain, year)
    if (r.pairs === 0) log("Rain split: no comparable test samples (is weather_daily filled? npm run weather)")
    else {
      const pct = (n: number) => ((n / r.pairs) * 100).toFixed(1)
      log(
        `Rain split (held-out ${year}, ${r.pairs} pairs with both bands): ` +
          `unsplit ${pct(r.baseInside)}% (mean width ${(r.baseWidth * 100).toFixed(1)} pts) vs ` +
          `rain-split ${pct(r.splitInside)}% (mean width ${(r.splitWidth * 100).toFixed(1)} pts)`
      )
    }
  } catch (err) {
    log(`Rain split skipped: ${(err as Error).message}`)
  }

  const { total, inside, noBand } = scoreHeldOut(seriesSamples, year)
  const coverage = total > 0 ? (inside / total) * 100 : 0
  log(
    `Backtest (held-out year ${year}) coverage: ${coverage.toFixed(1)}% (${inside}/${total}); ` +
      `${noBand} test samples had no band (too little prior history)`
  )
  return { coverage, total, inside, testYear: year }
}

if (require.main === module) {
  const supabase = createServiceClient()
  const envYear = process.env.BACKTEST_YEAR ? Number(process.env.BACKTEST_YEAR) : undefined
  if (envYear !== undefined && !Number.isInteger(envYear)) {
    console.error("BACKTEST_YEAR must be an integer year")
    process.exit(1)
  }
  runBacktest({ supabase, testYear: envYear }).catch((err) => {
    console.error("Backtest failed:", err.message)
    process.exit(1)
  })
}
