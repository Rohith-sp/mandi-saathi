import "server-only"

import { getRequestClient } from "../supabase/server"

export const ANALYTICS_SOURCE = "AGMARKNET (Ministry of Agriculture & Farmers Welfare)"

export interface SeasonCell {
  cropId: string
  isoWeek: number
  priceIndex: number // 100 = crop's all-years mean
  avgModalRsPerQtl: number
  years: number
}
export interface SpreadPoint {
  cropId: string
  month: string // YYYY-MM-01
  avgSpreadRsPerQtl: number
  avgSpreadPct: number
  days: number
  avgMandis: number
}
export interface VolatilityRow {
  mandiName: string
  cropId: string
  meanRsPerQtl: number
  cvPct: number
  priceDays: number
}
export interface ArrivalsPoint {
  cropId: string
  month: string
  avgModalRsPerQtl: number
  arrivalsTonnes: number
}
export interface Analytics {
  seasonality: SeasonCell[]
  spread: SpreadPoint[]
  volatility: VolatilityRow[]
  arrivals: ArrivalsPoint[]
  firstDate: string | null
  lastDate: string | null
  volatilityRange: { from: string; to: string } | null
}

/** Rows of the four analytics views (migration 0017), read with the signed-in user's session. */
export async function getAnalytics(): Promise<Analytics> {
  const supabase = await getRequestClient()
  const [s, sp, v, a] = await Promise.all([
    supabase.from("analytics_seasonality").select("*"),
    supabase.from("analytics_spread_monthly").select("*").order("month"),
    supabase.from("analytics_volatility_12m").select("*").order("cv_pct", { ascending: false }),
    supabase.from("analytics_arrivals_monthly").select("*").order("month"),
  ])
  for (const r of [s, sp, v, a]) if (r.error) throw r.error

  const seasonality: SeasonCell[] = (s.data ?? []).map((r) => ({
    cropId: r.crop_id as string,
    isoWeek: Number(r.iso_week),
    priceIndex: Number(r.price_index),
    avgModalRsPerQtl: Math.round(Number(r.avg_modal_price)),
    years: Number(r.years),
  }))
  const vol = v.data ?? []
  return {
    seasonality,
    spread: (sp.data ?? []).map((r) => ({
      cropId: r.crop_id as string,
      month: r.month as string,
      avgSpreadRsPerQtl: Number(r.avg_spread_rs_per_qtl),
      avgSpreadPct: Number(r.avg_spread_pct),
      days: Number(r.days),
      avgMandis: Number(r.avg_mandis),
    })),
    volatility: vol.map((r) => ({
      mandiName: r.mandi_name as string,
      cropId: r.crop_id as string,
      meanRsPerQtl: Number(r.mean_price),
      cvPct: Number(r.cv_pct),
      priceDays: Number(r.price_days),
    })),
    arrivals: (a.data ?? []).map((r) => ({
      cropId: r.crop_id as string,
      month: r.month as string,
      avgModalRsPerQtl: Number(r.avg_modal_price),
      arrivalsTonnes: Number(r.arrivals_tonnes),
    })),
    firstDate: ((s.data ?? [])[0]?.first_date as string | undefined) ?? null,
    lastDate: ((s.data ?? [])[0]?.last_date as string | undefined) ?? null,
    volatilityRange: vol.length
      ? {
          from: vol.map((r) => r.first_date as string).sort()[0],
          to: vol.map((r) => r.last_date as string).sort().slice(-1)[0],
        }
      : null,
  }
}
