import { CALC_CONFIG, CROPS } from "../calc/config"
import { sellFarAlone, sellLocal } from "../calc/options"
import { haversineKm } from "../pooling/group"

/**
 * Price-gap proof (pure): how often would a farmer who sells at the local APMC
 * have taken home more at the best other mandi within FAR_MANDI_MAX_KM, on the
 * same day, after commission, transit loss and a truck of their own?
 *
 * Uses the engine's own sellLocal / sellFarAlone, so the numbers match what the
 * call would have said. Same-day modal prices only (no staleness), road km =
 * straight line x ROAD_FACTOR, truck cost and commission from CALC_CONFIG
 * (estimates, see CALC_SPEC).
 */

export interface DayGap {
  date: string
  localNet: number
  bestFarNet: number
  bestFarMandi: string
}

export interface GapSummary {
  days: number
  farBetterPct: number
  gainOver: { thresholdRs: number; pct: number }
  medianGainRs: number
  mostOftenBest: string | null
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

/** Pure summary of daily gaps. Gain = best far net − local net, whole rupees. */
export function summarizeGaps(days: DayGap[], thresholdRs: number): GapSummary {
  const gains = days.map((d) => d.bestFarNet - d.localNet)
  const pct = (n: number) => (days.length ? Math.round((100 * n) / days.length) : 0)
  const bestCounts = new Map<string, number>()
  for (const d of days) {
    if (d.bestFarNet > d.localNet) bestCounts.set(d.bestFarMandi, (bestCounts.get(d.bestFarMandi) ?? 0) + 1)
  }
  const mostOftenBest = [...bestCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
  return {
    days: days.length,
    farBetterPct: pct(gains.filter((g) => g > 0).length),
    gainOver: { thresholdRs, pct: pct(gains.filter((g) => g > thresholdRs).length) },
    medianGainRs: days.length ? Math.round(median(gains)) : 0,
    mostOftenBest,
  }
}

/** Point from Supabase geography (hex EWKB, or GeoJSON if a view returns it). */
export function parsePoint(loc: unknown): { lat: number; lng: number } | null {
  if (loc && typeof loc === "object" && "coordinates" in loc) {
    const [lng, lat] = (loc as { coordinates: number[] }).coordinates
    return { lat, lng }
  }
  if (typeof loc !== "string" || loc.length < 42) return null
  const buf = Buffer.from(loc, "hex")
  const le = buf[0] === 1
  const type = le ? buf.readUInt32LE(1) : buf.readUInt32BE(1)
  const offset = type & 0x20000000 ? 9 : 5 // skip SRID when present
  const read = (o: number) => (le ? buf.readDoubleLE(o) : buf.readDoubleBE(o))
  return { lng: read(offset), lat: read(offset + 8) }
}

export interface GapMandi {
  id: string
  name: string
  district: string | null
  location: unknown
  commission_pct: number | string | null
}

/** Defaults for the dashboard proof (the CLI takes its own arguments). */
export const GAP_DEFAULTS = {
  cropId: "tomato",
  qtl: 15,
  district: "Kolar",
  windowDays: 365,
  thresholdRsPerQtl: 300,
} as const

/** Minimum comparable days before a mandi gets a row. */
export const MIN_GAP_DAYS = 30

export interface GapRow extends GapSummary {
  mandiId: string
  mandiName: string
}

/** Per-day comparison for one local mandi. prices: mandi_id -> (date -> modal Rs/qtl). */
export function dailyGaps(
  local: GapMandi,
  mandis: GapMandi[],
  prices: Map<string, Map<string, number>>,
  cropId: string,
  qtl: number
): DayGap[] {
  const crop = CROPS[cropId]
  if (!crop) throw new Error(`Unknown crop ${cropId}`)
  const lp = parsePoint(local.location)
  const localPrices = prices.get(local.id)
  if (!lp || !localPrices) return []
  const far = mandis
    .filter((m) => m.id !== local.id)
    .map((m) => {
      const p = parsePoint(m.location)
      return p ? { m, km: haversineKm(lp.lat, lp.lng, p.lat, p.lng) * CALC_CONFIG.ROAD_FACTOR } : null
    })
    .filter((x): x is { m: GapMandi; km: number } => !!x && x.km <= CALC_CONFIG.FAR_MANDI_MAX_KM)

  const days: DayGap[] = []
  for (const [date, localPrice] of localPrices) {
    const localNet = sellLocal({
      qtl, mandi: local.name, priceRsPerQtl: localPrice, priceAgeDays: 0,
      commissionPct: local.commission_pct != null ? Number(local.commission_pct) : undefined,
    }).netRs
    let best: { net: number; name: string } | null = null
    for (const { m, km } of far) {
      const p = prices.get(m.id)?.get(date)
      if (p === undefined) continue
      const net = sellFarAlone({
        qtl, mandi: m.name, priceRsPerQtl: p, priceAgeDays: 0, distanceKm: km,
        transitLossPct: crop.transitLossPct, commissionPct: m.commission_pct != null ? Number(m.commission_pct) : undefined,
      }).netRs
      if (!best || net > best.net) best = { net, name: m.name }
    }
    if (best) days.push({ date, localNet, bestFarNet: best.net, bestFarMandi: best.name })
  }
  return days
}

/** One summary row per mandi in the district with enough comparable days. */
export function priceGapRows(args: {
  mandis: GapMandi[]
  prices: Map<string, Map<string, number>>
  cropId: string
  qtl: number
  district: string
  thresholdRsPerQtl: number
}): GapRow[] {
  const rows: GapRow[] = []
  for (const local of args.mandis.filter((m) => m.district === args.district)) {
    const days = dailyGaps(local, args.mandis, args.prices, args.cropId, args.qtl)
    if (days.length < MIN_GAP_DAYS) continue
    rows.push({ mandiId: local.id, mandiName: local.name, ...summarizeGaps(days, args.thresholdRsPerQtl * args.qtl) })
  }
  return rows
}
