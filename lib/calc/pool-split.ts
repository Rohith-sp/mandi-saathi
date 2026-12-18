import { CALC_CONFIG } from "./config"
import { truckCost } from "./options"

/** Pure fair split of a pool's truck cost per member. See CALC_SPEC section 4.3.1. */

export interface PoolSplitMember {
  id: string
  quantityQtl: number
  lat: number
  lng: number
}

export interface PoolSplitMandi {
  lat: number
  lng: number
}

export interface PoolSplitShare {
  id: string
  quantityQtl: number
  /** Whole rupees: member's quintal share of the main trip. */
  mainShareRs: number
  /** Road km from the previous pickup point to this member (0 for the first pickup). */
  pickupKm: number
  /** Whole rupees: TRUCK_COST_PER_KM x pickupKm. */
  pickupRs: number
  totalRs: number
  perQtlRs: number
}

export interface PoolSplit {
  /** Members in pickup order (farthest from the mandi first). */
  shares: PoolSplitShare[]
  trucks: number
  /** Road km from the last pickup to the mandi. */
  mainKm: number
  /** Whole rupees; equals the sum of every member's totalRs exactly. */
  totalRs: number
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (x: number) => (x * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

function roadKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  return haversineKm(lat1, lng1, lat2, lng2) * CALC_CONFIG.ROAD_FACTOR
}

export function splitPoolTruckCost(members: PoolSplitMember[], mandi: PoolSplitMandi): PoolSplit {
  const valid = members.filter((m) => m.quantityQtl > 0)
  if (valid.length === 0) return { shares: [], trucks: 0, mainKm: 0, totalRs: 0 }

  const poolQtl = valid.reduce((s, m) => s + m.quantityQtl, 0)
  const trucks = Math.max(1, Math.ceil(poolQtl / CALC_CONFIG.TRUCK_CAPACITY_QTL))
  const perKm = CALC_CONFIG.TRUCK_COST_PER_KM

  const ordered = valid
    .map((m) => ({ m, d: roadKm(m.lat, m.lng, mandi.lat, mandi.lng) }))
    .sort((a, b) => b.d - a.d || (a.m.id < b.m.id ? -1 : 1))
    .map((x) => x.m)

  const pickupKms = ordered.map((m, i) =>
    i === 0 ? 0 : roadKm(ordered[i - 1].lat, ordered[i - 1].lng, m.lat, m.lng)
  )
  const last = ordered[ordered.length - 1]
  const mainKm = roadKm(last.lat, last.lng, mandi.lat, mandi.lng)

  const mainCostRs = truckCost(mainKm) * trucks
  const exactTotal = mainCostRs + perKm * pickupKms.reduce((s, k) => s + k, 0)
  const totalRs = Math.round(exactTotal)

  const shares = ordered.map((m, i) => {
    const mainShareRs = Math.round((mainCostRs * m.quantityQtl) / poolQtl)
    const pickupRs = Math.round(perKm * pickupKms[i])
    return {
      id: m.id,
      quantityQtl: m.quantityQtl,
      mainShareRs,
      pickupKm: Math.round(pickupKms[i] * 10) / 10,
      pickupRs,
      totalRs: mainShareRs + pickupRs,
      perQtlRs: 0,
    }
  })

  // Rounding remainder goes to the largest member (first on ties) so the sum is exact.
  const diff = totalRs - shares.reduce((s, x) => s + x.totalRs, 0)
  if (diff !== 0) {
    let big = 0
    shares.forEach((x, i) => {
      if (x.quantityQtl > shares[big].quantityQtl) big = i
    })
    shares[big].mainShareRs += diff
    shares[big].totalRs += diff
  }
  for (const x of shares) x.perQtlRs = Math.round(x.totalRs / x.quantityQtl)

  return { shares, trucks, mainKm: Math.round(mainKm * 10) / 10, totalRs }
}
