/**
 * Pure pooling grouping algorithm per ARCHITECTURE §3.4.
 * No I/O, no Supabase, no fetch. Same inputs → same outputs.
 *
 * Algorithm (greedy, deterministic):
 * 1. Open requests grouped by (fpo, crop, sale_week).
 * 2. Within a group, sort by quantity desc, then id asc. Take first unassigned as seed.
 * 3. Walk remaining unassigned within POOL_RADIUS_KM of seed (nearest first,
 *    ties by id), add each only if total ≤ TRUCK_CAPACITY_QTL.
 * 4. Warehouse pool (storable crop, reachable WDRA warehouse): when the truck
 *    would not be full and ALL nearby members together (no truck cap, a
 *    warehouse holds thousands of quintals) have total × local price × LTV ≥
 *    LOAN_MIN, the group deposits together at the nearest WDRA warehouse so the
 *    loan becomes reachable (CALC_SPEC §10). Ragi at ₹2000 needs about 67 qtl.
 * 5. Else if total ≥ TRUCK_CAPACITY_QTL × POOL_MIN_FILL → truck pool, target =
 *    far mandi with the highest average pooled net (CALC_SPEC §4.3) for members.
 * 6. Repeat with next unassigned seed.
 */

import { CALC_CONFIG, CROPS } from "../calc/config"
import { sellFarPooled } from "../calc/options"

const ROAD_FACTOR = CALC_CONFIG.ROAD_FACTOR

export interface PoolingRequest {
  id: string
  fpoId?: string | null
  cropId: string
  quantityQtls: number
  lat: number
  lng: number
  saleWeek: string
  poolInterest: boolean | null
}

/** Latest non-stale price of one crop at one mandi, with mandi coordinates. */
export interface PoolingMandiPrice {
  mandiId: string
  name: string
  cropId: string
  lat: number
  lng: number
  priceRsPerQtl: number
  priceAgeDays: number
  commissionPct?: number | null
}

export interface PoolingWarehouse {
  id: string
  name: string
  lat: number
  lng: number
  wdraRegistered: boolean
  chargePerQtPerMonth?: number
}

export interface ProposedPool {
  type: "truck" | "warehouse"
  fpoId: string | null
  cropId: string
  saleWeek: string
  memberIds: string[]
  totalQtls: number
  targetMandiId?: string
  targetWarehouseId?: string
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371
  const toRad = (x: number) => (x * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return R * c
}

function roadKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  return haversineKm(lat1, lng1, lat2, lng2) * ROAD_FACTOR
}

export interface GroupingInputs {
  requests: PoolingRequest[]
  mandiPrices: PoolingMandiPrice[]
  warehouses: PoolingWarehouse[]
}

/** Deterministic request order: quantity desc, then id asc. */
export function compareRequests(a: PoolingRequest, b: PoolingRequest): number {
  if (b.quantityQtls !== a.quantityQtls) return b.quantityQtls - a.quantityQtls
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
}

function groupKey(r: PoolingRequest): string {
  return JSON.stringify([r.fpoId ?? null, r.cropId, r.saleWeek])
}

/**
 * Run pure grouping. Returns proposed pools and unassigned request ids.
 */
export function groupPools(inputs: GroupingInputs): {
  pools: ProposedPool[]
  unassigned: string[]
} {
  const { requests, mandiPrices, warehouses } = inputs

  const eligible = requests.filter((r) => r.poolInterest !== false)
  const assigned = new Set<string>()
  const pools: ProposedPool[] = []

  // Group by (fpoId, cropId, saleWeek); iterate groups in sorted key order.
  const byGroup = new Map<string, PoolingRequest[]>()
  for (const r of eligible) {
    const key = groupKey(r)
    const list = byGroup.get(key)
    if (list) list.push(r)
    else byGroup.set(key, [r])
  }
  const keys = [...byGroup.keys()].sort()

  for (const key of keys) {
    const group = byGroup.get(key)!
    const { fpoId, cropId, saleWeek } = {
      fpoId: group[0].fpoId ?? null,
      cropId: group[0].cropId,
      saleWeek: group[0].saleWeek,
    }
    const cropInfo = CROPS[cropId]
    if (!cropInfo) continue
    const cropPrices = mandiPrices.filter((m) => m.cropId === cropId)

    const sorted = [...group].sort(compareRequests)

    for (const seed of sorted) {
      if (assigned.has(seed.id)) continue

      let totalQtls = seed.quantityQtls
      const members: PoolingRequest[] = [seed]

      const candidates = sorted
        .filter((r) => !assigned.has(r.id) && r.id !== seed.id)
        .map((r) => ({ r, distKm: haversineKm(seed.lat, seed.lng, r.lat, r.lng) }))
        .filter((c) => c.distKm <= CALC_CONFIG.POOL_RADIUS_KM)
        .sort((a, b) => a.distKm - b.distKm || compareRequests(a.r, b.r))

      for (const { r } of candidates) {
        if (totalQtls + r.quantityQtls <= CALC_CONFIG.TRUCK_CAPACITY_QTL) {
          totalQtls += r.quantityQtls
          members.push(r)
        }
      }

      const minFill = CALC_CONFIG.TRUCK_CAPACITY_QTL * CALC_CONFIG.POOL_MIN_FILL
      const local = nearestPrice(cropPrices, seed.lat, seed.lng)

      // Warehouse pool first: uncapped membership, only for a truck that would
      // not be full (a full truck is already a good pool).
      if (cropInfo.storable && local && local.priceRsPerQtl > 0 && totalQtls < CALC_CONFIG.TRUCK_CAPACITY_QTL) {
        const everyone = [
          seed,
          ...candidates.map((c) => c.r),
        ]
        const everyoneQtls = everyone.reduce((sum, r) => sum + r.quantityQtls, 0)
        const wh = selectWarehouseTarget(warehouses, seed.lat, seed.lng)
        if (wh && everyoneQtls * local.priceRsPerQtl * CALC_CONFIG.LOAN_LTV >= CALC_CONFIG.LOAN_MIN) {
          pools.push({
            type: "warehouse",
            fpoId,
            cropId,
            saleWeek,
            memberIds: everyone.map((m) => m.id),
            totalQtls: everyoneQtls,
            targetWarehouseId: wh.id,
          })
          for (const m of everyone) assigned.add(m.id)
          continue
        }
      }

      const memberIds = members.map((m) => m.id)

      if (totalQtls >= minFill) {
        const target = selectTruckTarget({
          prices: cropPrices,
          localMandiId: local?.mandiId,
          members,
          poolQty: totalQtls,
          transitLossPct: cropInfo.transitLossPct,
        })
        pools.push({
          type: "truck",
          fpoId,
          cropId,
          saleWeek,
          memberIds,
          totalQtls,
          targetMandiId: target?.mandiId,
        })
        for (const id of memberIds) assigned.add(id)
      }
      // else: no pool, members remain open
    }
  }

  const unassigned = eligible.filter((r) => !assigned.has(r.id)).map((r) => r.id)
  return { pools, unassigned }
}

/** Nearest mandi with a non-stale price for the crop (CALC_SPEC §3 localMandi). */
function nearestPrice(
  prices: PoolingMandiPrice[],
  lat: number,
  lng: number
): PoolingMandiPrice | undefined {
  let best: { p: PoolingMandiPrice; d: number } | undefined
  for (const p of prices) {
    const d = haversineKm(lat, lng, p.lat, p.lng)
    if (!best || d < best.d || (d === best.d && p.mandiId < best.p.mandiId)) best = { p, d }
  }
  return best?.p
}

/**
 * Far mandi (not the seed's local mandi, within FAR_MANDI_MAX_KM road km of
 * every member) with the highest average sell_far_pooled net across members.
 */
export function selectTruckTarget(inputs: {
  prices: PoolingMandiPrice[]
  localMandiId: string | undefined
  members: PoolingRequest[]
  poolQty: number
  transitLossPct: number
}): { mandiId: string; avgNetRs: number } | undefined {
  const { prices, localMandiId, members, poolQty, transitLossPct } = inputs
  let best: { mandiId: string; avgNetRs: number } | undefined

  for (const m of prices) {
    if (m.mandiId === localMandiId) continue
    const distances = members.map((r) => roadKm(r.lat, r.lng, m.lat, m.lng))
    if (distances.some((d) => d > CALC_CONFIG.FAR_MANDI_MAX_KM)) continue

    let sum = 0
    members.forEach((r, i) => {
      sum += sellFarPooled({
        mandi: m.name,
        qtl: r.quantityQtls,
        priceRsPerQtl: m.priceRsPerQtl,
        priceAgeDays: m.priceAgeDays,
        commissionPct: m.commissionPct ?? undefined,
        distanceKm: distances[i],
        transitLossPct,
        poolQty,
        poolBasis: "observed",
      }).netRs
    })
    const avgNetRs = sum / members.length
    if (
      !best ||
      avgNetRs > best.avgNetRs ||
      (avgNetRs === best.avgNetRs && m.mandiId < best.mandiId)
    ) {
      best = { mandiId: m.mandiId, avgNetRs }
    }
  }
  return best
}

export function selectWarehouseTarget(
  warehouses: PoolingWarehouse[],
  lat: number,
  lng: number
): (PoolingWarehouse & { distanceKm: number }) | undefined {
  return warehouses
    .filter((warehouse) => warehouse.wdraRegistered)
    .map((warehouse) => ({ ...warehouse, distanceKm: roadKm(lat, lng, warehouse.lat, warehouse.lng) }))
    .filter((warehouse) => warehouse.distanceKm <= CALC_CONFIG.WAREHOUSE_MAX_KM)
    .sort((a, b) => a.distanceKm - b.distanceKm || a.id.localeCompare(b.id))[0]
}
