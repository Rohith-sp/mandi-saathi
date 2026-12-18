import { createServiceClient } from "../lib/supabase/service"
import { CALC_CONFIG, CROPS } from "../lib/calc/config"
import { sellFarAlone, sellLocal } from "../lib/calc/options"
import { haversineKm } from "../lib/pooling/group"
import { MS_PER_DAY, kolkataDate } from "../lib/calc/time"

/**
 * Problem proof: how often would a farmer who sells at the local APMC have
 * taken home more at the best other mandi within FAR_MANDI_MAX_KM, on the
 * same day, after commission, transit loss and a truck of their own?
 *
 * Uses the engine's own sellLocal / sellFarAlone (lib/calc), so the numbers
 * match what the call would have said. Same-day modal prices only (no
 * staleness), road km = straight line × ROAD_FACTOR, truck cost and commission
 * from CALC_CONFIG (estimates, see CALC_SPEC).
 *
 * Usage: npm run gap -- [crop=tomato] [qtl=15] [district=Kolar] [days=365]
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

async function main() {
  const args = Object.fromEntries(process.argv.slice(2).map((a) => a.split("=") as [string, string]))
  const cropId = args.crop ?? "tomato"
  const qtl = Number(args.qtl ?? 15)
  const district = args.district ?? "Kolar"
  const windowDays = Number(args.days ?? 365)
  const crop = CROPS[cropId]
  if (!crop) throw new Error(`Unknown crop ${cropId}`)

  const supabase = createServiceClient()
  const { data: mandis, error } = await supabase.from("mandis").select("id, name, district, location, commission_pct")
  if (error) throw error

  const since = kolkataDate(new Date(Date.now() - windowDays * MS_PER_DAY))
  const prices = new Map<string, Map<string, number>>() // mandi_id → date → modal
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

  const points = new Map((mandis ?? []).map((m) => [m.id, parsePoint(m.location)]))
  const threshold = 300
  console.log(`Crop ${cropId}, ${qtl} qtl, same-day modal prices since ${since}, far mandis within ${CALC_CONFIG.FAR_MANDI_MAX_KM} road km`)
  console.log(`| Local mandi | Days | Nearby mandi pays more | Gain > ₹${threshold}/qtl | Median gain per trip (₹) | Most often best |`)
  console.log("|---|---|---|---|---|---|")

  for (const local of (mandis ?? []).filter((m) => m.district === district)) {
    const lp = points.get(local.id)
    const localPrices = prices.get(local.id)
    if (!lp || !localPrices) continue
    const far = (mandis ?? [])
      .filter((m) => m.id !== local.id)
      .map((m) => {
        const p = points.get(m.id)
        return p ? { m, km: haversineKm(lp.lat, lp.lng, p.lat, p.lng) * CALC_CONFIG.ROAD_FACTOR } : null
      })
      .filter((x): x is { m: NonNullable<typeof mandis>[number]; km: number } => !!x && x.km <= CALC_CONFIG.FAR_MANDI_MAX_KM)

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
    if (days.length < 30) continue // too few comparable days to say anything
    const s = summarizeGaps(days, threshold * qtl)
    console.log(`| ${local.name} | ${s.days} | ${s.farBetterPct}% | ${s.gainOver.pct}% | ${s.medianGainRs} | ${s.mostOftenBest ?? "-"} |`)
  }
}

if (process.argv[1]?.endsWith("price-gap.ts")) {
  main().catch((err) => {
    console.error(err)
    process.exit(1)
  })
}
