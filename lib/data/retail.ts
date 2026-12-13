import "server-only"

import { CALC_CONFIG } from "../calc/config"
import { kolkataDate } from "../calc/time"
import { median } from "../ingest/weather"
import { farmerSharePct } from "../ingest/retail"
import { getRequestClient } from "../supabase/server"

export interface RetailComparison {
  store: string
  cropId: string
  cropNameEn: string
  retailRsPerKg: number
  retailDate: string
  sourceUrl: string
  note: string | null
  /** Median of each fresh mandi's latest modal price for the crop (Rs/qtl); null if none fresh. */
  mandiModalRsPerQtl: number | null
  mandiCount: number
  farmerSharePct: number | null
}

/** Latest retail row per (store, crop) next to the current mandi modal price. RLS: signed-in only. */
export async function listRetailComparison(): Promise<RetailComparison[]> {
  const supabase = await getRequestClient()
  const [retail, latest, crops] = await Promise.all([
    supabase
      .from("retail_prices")
      .select("store, crop_id, price_rs_per_kg, price_date, source_url, note")
      .order("price_date", { ascending: false }),
    supabase.from("latest_prices").select("crop_id, modal_price, price_date"),
    supabase.from("crops").select("id, name_en"),
  ])
  if (retail.error) throw retail.error
  if (latest.error) throw latest.error
  if (crops.error) throw crops.error

  const today = Date.parse(`${kolkataDate(new Date())}T00:00:00Z`)
  const fresh = new Map<string, number[]>()
  for (const p of latest.data ?? []) {
    if (!p.crop_id || p.modal_price === null || !p.price_date) continue
    const age = Math.round((today - Date.parse(`${p.price_date}T00:00:00Z`)) / 86_400_000)
    if (age > CALC_CONFIG.PRICE_STALE_DAYS) continue
    const g = fresh.get(p.crop_id) ?? []
    g.push(Number(p.modal_price))
    fresh.set(p.crop_id, g)
  }
  const names = new Map((crops.data ?? []).map((c) => [c.id, c.name_en]))

  const seen = new Set<string>()
  const out: RetailComparison[] = []
  for (const r of retail.data ?? []) {
    const key = `${r.store}|${r.crop_id}`
    if (seen.has(key)) continue // rows are newest first
    seen.add(key)
    const modals = fresh.get(r.crop_id) ?? []
    const mandi = modals.length ? median(modals) : null
    out.push({
      store: r.store,
      cropId: r.crop_id,
      cropNameEn: names.get(r.crop_id) ?? r.crop_id,
      retailRsPerKg: Number(r.price_rs_per_kg),
      retailDate: r.price_date,
      sourceUrl: r.source_url,
      note: r.note,
      mandiModalRsPerQtl: mandi,
      mandiCount: modals.length,
      farmerSharePct: mandi === null ? null : farmerSharePct(mandi, Number(r.price_rs_per_kg)),
    })
  }
  return out
}
