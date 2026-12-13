// rain_note: heavy rain forecast in the farmer's district in the next few days
// (CALC_SPEC section 11). Pure: the outlook is read by lib/data/weather.ts.
// It states the forecast only. It never changes the ranking and never says what to do.

import { CALC_CONFIG } from "./config"

export interface RainOutlook {
  district: string
  heavyRainDates: string[] // YYYY-MM-DD, IST, ascending
  totalMm: number // rain over the whole window
}

export interface RainNote {
  district: string
  heavyRainDates: string[]
  totalMm: number
  say: string
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

/** "2026-12-17" -> "17 Dec". */
function dayMonth(iso: string): string {
  const [, m, d] = iso.split("-").map(Number)
  return `${d} ${MONTHS[m - 1]}`
}

function joinDates(dates: string[]): string {
  const parts = dates.map(dayMonth)
  return parts.length <= 1 ? parts.join("") : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`
}

/** Null when no day in the window reaches the heavy-rain threshold. */
export function rainNote(outlook: RainOutlook | null): RainNote | null {
  if (!outlook || outlook.heavyRainDates.length === 0) return null
  return {
    district: outlook.district,
    heavyRainDates: outlook.heavyRainDates,
    totalMm: outlook.totalMm,
    say:
      `Heavy rain, ${CALC_CONFIG.HEAVY_RAIN_MM_PER_DAY} mm or more in a day, is forecast in ${outlook.district} ` +
      `district on ${joinDates(outlook.heavyRainDates)}.`,
  }
}
