// Pure helpers for weather ingestion and rain anomaly. No I/O, no Date.now().
// Source: Open-Meteo (https://open-meteo.com, CC BY 4.0), daily values in Asia/Kolkata.

import { CALC_CONFIG } from "../calc/config"

/** IMD "heavy rain" threshold; the value lives in lib/calc/config.ts. */
export const HEAVY_RAIN_MM_PER_DAY = CALC_CONFIG.HEAVY_RAIN_MM_PER_DAY
/** Trailing window used for the rainfall anomaly split in the backtest. */
export const RAIN_ANOMALY_WINDOW_DAYS = 14

export interface WeatherDay {
  date: string // YYYY-MM-DD, IST
  rainMm: number | null
  tmaxC: number | null
  tminC: number | null
}

interface OpenMeteoDaily {
  time?: string[]
  precipitation_sum?: (number | null)[]
  temperature_2m_max?: (number | null)[]
  temperature_2m_min?: (number | null)[]
}

/** Parse an Open-Meteo `daily` block. Throws on a malformed body. */
export function parseOpenMeteo(body: unknown): WeatherDay[] {
  const daily = (body as { daily?: OpenMeteoDaily } | null)?.daily
  if (!daily?.time || !Array.isArray(daily.time)) throw new Error("open_meteo_bad_body")
  const num = (v: number | null | undefined) => (typeof v === "number" && Number.isFinite(v) ? v : null)
  return daily.time.map((date, i) => ({
    date,
    rainMm: num(daily.precipitation_sum?.[i]),
    tmaxC: num(daily.temperature_2m_max?.[i]),
    tminC: num(daily.temperature_2m_min?.[i]),
  }))
}

export interface DistrictPoint {
  district: string
  lat: number
  lng: number
}

/**
 * One point per district: the mean of its mandis' coordinates (seed file / DB).
 * It is only used to ask Open-Meteo for a 9 km grid cell, so a mean is enough.
 */
export function districtPoints(
  mandis: { district: string; lat: number | null; lng: number | null }[]
): DistrictPoint[] {
  const acc = new Map<string, { lat: number; lng: number; n: number }>()
  for (const m of mandis) {
    if (m.lat === null || m.lng === null) continue
    const a = acc.get(m.district) ?? { lat: 0, lng: 0, n: 0 }
    a.lat += m.lat
    a.lng += m.lng
    a.n++
    acc.set(m.district, a)
  }
  return [...acc].map(([district, a]) => ({
    district,
    lat: Number((a.lat / a.n).toFixed(4)),
    lng: Number((a.lng / a.n).toFixed(4)),
  }))
}

/** Add whole days to a YYYY-MM-DD date. */
export function addDaysIso(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

/** Sum of rain over the `windowDays` days ending on `date` (inclusive). Null if no day is known. */
export function trailingRainMm(rainByDate: Map<string, number>, date: string, windowDays: number): number | null {
  let sum = 0
  let known = 0
  for (let k = 0; k < windowDays; k++) {
    const v = rainByDate.get(addDaysIso(date, -k))
    if (v !== undefined) {
      sum += v
      known++
    }
  }
  return known >= Math.ceil(windowDays * 0.7) ? sum : null
}

/** Median of a non-empty list. */
export function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b)
  const mid = s.length >> 1
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2
}
