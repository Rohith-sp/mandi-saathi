import { createServiceClient } from "../lib/supabase/service"
import {
  bandFromChanges,
  changeSamples,
  fetchAllPrices,
  groupByMandiCrop,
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
