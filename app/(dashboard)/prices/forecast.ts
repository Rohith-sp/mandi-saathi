import "server-only"

import { FORECAST_CONFIG } from "@/lib/calc/config"
import { kolkataISOWeek } from "@/lib/calc/time"
import { getRequestClient } from "@/lib/supabase/server"

/** Forecast band as fractional change (r10/r50/r90) for one mandi + crop. */
export interface ForecastBand {
  r10: number
  r50: number
  r90: number
}

/** Forecast rows for the current ISO week, keyed `${mandi_id}|${crop_id}`. */
export async function listCurrentForecasts(): Promise<Map<string, ForecastBand>> {
  const out = new Map<string, ForecastBand>()
  const supabase = await getRequestClient()
  const { data, error } = await supabase
    .from("forecasts")
    .select("mandi_id, crop_id, r10, r50, r90")
    .eq("iso_week", kolkataISOWeek(new Date()))
    .eq("horizon_weeks", FORECAST_CONFIG.HORIZON_WEEKS)
  if (error) return out
  for (const row of data ?? []) {
    out.set(`${row.mandi_id}|${row.crop_id}`, {
      r10: Number(row.r10),
      r50: Number(row.r50),
      r90: Number(row.r90),
    })
  }
  return out
}
