import "server-only"
import { createServiceClient } from "../supabase/service"
import { HEAVY_RAIN_MM_PER_DAY } from "../ingest/weather"

export interface RainOutlook {
  heavyRainDays: number
  totalMm: number
}

/**
 * Rain in `district` over `days` days starting at `fromDate` (YYYY-MM-DD, IST, inclusive).
 * Reads only `weather_daily` (filled by scripts/ingest-weather.ts); never calls Open-Meteo.
 * No rows for the district or window -> zeros, so callers add no warning.
 * "Heavy" = at least HEAVY_RAIN_MM_PER_DAY (IMD heavy-rain class).
 */
export async function getRainOutlook(district: string, fromDate: string, days: number): Promise<RainOutlook> {
  const [y, m, d] = fromDate.split("-").map(Number)
  const to = new Date(Date.UTC(y, m - 1, d + Math.max(days, 1) - 1)).toISOString().slice(0, 10)
  const supabase = createServiceClient()
  const { data, error } = await supabase
    .from("weather_daily")
    .select("rain_mm")
    .eq("district", district)
    .gte("date", fromDate)
    .lte("date", to)
  if (error) throw error
  let heavyRainDays = 0
  let totalMm = 0
  for (const r of data ?? []) {
    const mm = r.rain_mm === null ? 0 : Number(r.rain_mm)
    totalMm += mm
    if (mm >= HEAVY_RAIN_MM_PER_DAY) heavyRainDays++
  }
  return { heavyRainDays, totalMm: Math.round(totalMm * 10) / 10 }
}
