// Pure helpers for finding mandis near the pilot villages. No I/O.
import { haversineKm, type LatLng } from "../geo/places"

/** Feed market names that are not APMC yards (TN farmers' markets). Skipped, never added. */
export const NON_APMC = /uzhavar\s*sandhai/i

/** Min estimated road km (straight line x roadFactor) from any village to the point. */
export function minRoadKm(point: LatLng, villages: LatLng[], roadFactor: number): number {
  let best = Infinity
  for (const v of villages) {
    const d = haversineKm(v, point)
    if (d < best) best = d
  }
  return best * roadFactor
}

export interface FeedMarket {
  state: string
  district: string
  market: string
  crops: string[] // our crop ids seen in the window
  days: number // number of (crop, day) hits
}

/** Fold feed rows into one entry per (state, district, market). */
export function foldMarkets(
  rows: { state: string; district: string; market: string; crop: string }[]
): FeedMarket[] {
  const out = new Map<string, FeedMarket>()
  for (const r of rows) {
    if (NON_APMC.test(r.market)) continue
    const key = `${r.state}|${r.district}|${r.market}`.toLowerCase()
    const e = out.get(key) ?? { state: r.state, district: r.district, market: r.market, crops: [], days: 0 }
    if (!e.crops.includes(r.crop)) e.crops.push(r.crop)
    e.days++
    out.set(key, e)
  }
  return [...out.values()]
}
