import "server-only"
import type { createServiceClient } from "../supabase/server"
import { HEAVY_RAIN_MM_PER_DAY } from "../ingest/weather"
import type { RainOutlook } from "../calc/rain"

export type { RainOutlook }

type Db = ReturnType<typeof createServiceClient>

/**
 * Rain in `district` over `days` days starting at `fromDate` (YYYY-MM-DD, IST, inclusive).
 * Reads only `weather_daily` (filled by scripts/ingest-weather.ts, archive plus 16-day
 * forecast); never calls Open-Meteo. No rows for the district or window -> no heavy days,
 * so callers add no warning. "Heavy" = at least HEAVY_RAIN_MM_PER_DAY (IMD heavy-rain class).
 */
export async function getRainOutlook({
  supabase,
  district,
  fromDate,
  days,
}: {
  supabase: Db
  district: string
  fromDate: string
  days: number
}): Promise<RainOutlook> {
  const [y, m, d] = fromDate.split("-").map(Number)
  const to = new Date(Date.UTC(y, m - 1, d + Math.max(days, 1) - 1)).toISOString().slice(0, 10)
  const { data, error } = await supabase
    .from("weather_daily")
    .select("date, rain_mm")
    .eq("district", district)
    .gte("date", fromDate)
    .lte("date", to)
    .order("date")
  if (error) throw error
  const heavyRainDates: string[] = []
  let totalMm = 0
  for (const r of data ?? []) {
    const mm = r.rain_mm === null ? 0 : Number(r.rain_mm)
    totalMm += mm
    if (mm >= HEAVY_RAIN_MM_PER_DAY) heavyRainDates.push(r.date)
  }
  return { district, heavyRainDates, totalMm: Math.round(totalMm * 10) / 10 }
}
