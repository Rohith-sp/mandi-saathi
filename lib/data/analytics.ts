import "server-only"

import { MS_PER_DAY, kolkataDate } from "../calc/time"
import { GAP_DEFAULTS, priceGapRows, type GapRow } from "../analytics/price-gap"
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

export interface PriceGap {
  rows: GapRow[]
  cropId: string
  qtl: number
  district: string
  thresholdRsPerQtl: number
  since: string
}

/** Same-day tomato price gap per Kolar mandi, last 365 days: one paged prices query, session client (RLS). */
export async function getPriceGap(): Promise<PriceGap> {
  const { cropId, qtl, district, windowDays, thresholdRsPerQtl } = GAP_DEFAULTS
  const supabase = await getRequestClient()
  const since = kolkataDate(new Date(Date.now() - windowDays * MS_PER_DAY))
  const { data: mandis, error } = await supabase.from("mandis").select("id, name, district, location, commission_pct")
  if (error) throw error

  const prices = new Map<string, Map<string, number>>()
  for (let from = 0; ; from += 1000) {
    const { data, error: e } = await supabase
      .from("prices")
      .select("mandi_id, price_date, modal_price")
      .eq("crop_id", cropId)
      .gte("price_date", since)
      .order("mandi_id")
      .order("price_date")
      .range(from, from + 999)
    if (e) throw e
    for (const r of data ?? []) {
      if (!prices.has(r.mandi_id)) prices.set(r.mandi_id, new Map())
      prices.get(r.mandi_id)!.set(r.price_date, Number(r.modal_price))
    }
    if ((data ?? []).length < 1000) break
  }
  const rows = priceGapRows({ mandis: mandis ?? [], prices, cropId, qtl, district, thresholdRsPerQtl })
  return { rows, cropId, qtl, district, thresholdRsPerQtl, since }
}
