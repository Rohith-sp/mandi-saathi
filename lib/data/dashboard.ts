import "server-only"

import { cache } from "react"
import type { User } from "@supabase/supabase-js"
import { CALC_CONFIG } from "../calc/config"
import { kolkataDate, kolkataSaleWeek, MS_PER_DAY } from "../calc/time"
import { getAuthUser, getRequestClient } from "../supabase/server"
import { maskPhone } from "./mask"
import { parsePoint } from "@/app/(dashboard)/map/data"

/**
 * Data access for the FPO dashboard. Uses the per-request cached Supabase
 * server client (anon key + user session). RLS enforces that operators see
 * only their own FPO's data; the explicit fpo_id filters are a second check
 * and let Postgres use the (fpo_id, created_at) indexes.
 *
 * Phone numbers are masked here, so full numbers never reach a component.
 */

export interface OperatorContext {
  user: User | null
  /** null when signed in but no operators row links the user to an FPO. */
  fpoId: string | null
  /** Read-only operator: may read its FPO, may not confirm pools or send side effects. */
  readOnly: boolean
}

/** Signed-in user and their FPO, once per request. */
export const getOperatorContext = cache(async (): Promise<OperatorContext> => {
  const user = await getAuthUser()
  if (!user) return { user: null, fpoId: null, readOnly: false }

  const supabase = await getRequestClient()
  const { data: operator } = await supabase
    .from("operators")
    .select("fpo_id, read_only")
    .eq("user_id", user.id)
    .maybeSingle()

  return {
    user,
    fpoId: (operator?.fpo_id as string | undefined) ?? null,
    readOnly: operator?.read_only === true,
  }
})

export async function getOperatorFpoId(): Promise<string | null> {
  return (await getOperatorContext()).fpoId
}

export interface DashboardRequest {
  id: string
  crop_id: string
  crop_name_en: string
  crop_name_kn: string
  quantity_qtl: number
  debt_rupees: number
  village_name: string
  status: string
  pool_interest: boolean | null
  /** good | medium | low; null when the farmer was not asked (migration 0013). */
  quality: string | null
  days_since_harvest: number | null
  /** yes | no | not_asked; null when the question was not reached. */
  loan_interest: string | null
  created_at: string
  farmer_phone_masked: string
}

export interface DashboardRequestPage {
  rows: DashboardRequest[]
  page: number
  hasMore: boolean
}

/** Narrow row for the map page: no phone, no debt. */
export interface DashboardMapRequest {
  id: string
  crop_name_en: string
  crop_name_kn: string
  quantity_qtl: number
  village_name: string
}

export interface DashboardPool {
  id: string
  type: string
  total_qtl: number
  status: string
  pickup_date: string | null
  pickup_place: string | null
  vehicle_note: string | null
  created_at: string
  member_count: number
  target_mandi_name: string | null
}

export interface DashboardPoolMember {
  id: string
  response: string
  responded_at: string | null
  sale_request_id: string | null
  quantity_qtl: number
  farmer_phone_masked: string
  village_name: string
  /** Village point for the truck-cost split; null when unreadable. */
  village_point: { lat: number; lng: number } | null
}

export interface DashboardPoolDetail {
  pool: {
    id: string
    type: string
    total_qtl: number
    status: string
    pickup_date: string | null
    pickup_place: string | null
    vehicle_note: string | null
    target_mandi_name: string | null
    target_warehouse_name: string | null
    /** Target mandi point for the truck-cost split. */
    target_mandi_point: { lat: number; lng: number } | null
  }
  members: DashboardPoolMember[]
  /** Set when the members query failed; the page shows it instead of "0 members". */
  membersError: string | null
}

export interface DashboardPrice {
  mandi_id: string
  mandi_name: string
  district: string
  crop_id: string
  crop_name_en: string
  crop_name_kn: string
  modal_price: number
  price_date: string
  price_age_days: number
  is_stale: boolean
}

type Embedded<T> = T | T[] | null | undefined
function one<T>(v: Embedded<T>): T | null {
  if (Array.isArray(v)) return v[0] ?? null
  return v ?? null
}

type CropEmbed = { name_en?: string; name_kn?: string }
type FarmerEmbed = { phone?: string | null; villages?: Embedded<{ name?: string; location?: unknown }> }

/**
 * One page of sale requests for an FPO, newest first. Fetches pageSize + 1
 * rows to know whether a next page exists without a count query.
 */
export async function listRequests({
  fpoId,
  crop,
  week,
  status,
  page = 1,
  pageSize,
}: {
  fpoId: string
  crop?: string
  week?: string
  status?: string
  page?: number
  pageSize: number
}): Promise<DashboardRequestPage> {
  const supabase = await getRequestClient()
  const from = (page - 1) * pageSize
  let query = supabase
    .from("sale_requests")
    .select(
      `id, crop_id, quantity_qtl, debt_rupees, status, pool_interest, quality, days_since_harvest, loan_interest, created_at,
       crops (name_en, name_kn),
       farmers (phone, villages (name))`
    )
    .eq("fpo_id", fpoId)
    .order("created_at", { ascending: false })
    .range(from, from + pageSize)

  if (crop) query = query.eq("crop_id", crop)
  if (week) query = query.eq("sale_week", week)
  if (status) query = query.eq("status", status)

  const { data, error } = await query
  if (error) throw error

  const all = (data ?? []) as Record<string, unknown>[]
  const rows = all.slice(0, pageSize).map((row) => {
    const crops = one(row.crops as Embedded<CropEmbed>)
    const farmer = one(row.farmers as Embedded<FarmerEmbed>)
    return {
      id: String(row.id),
      crop_id: String(row.crop_id),
      crop_name_en: crops?.name_en ?? "",
      crop_name_kn: crops?.name_kn ?? "",
      quantity_qtl: Number(row.quantity_qtl),
      debt_rupees: Number(row.debt_rupees ?? 0),
      village_name: one(farmer?.villages)?.name ?? "",
      status: String(row.status),
      pool_interest: (row.pool_interest as boolean | null) ?? null,
      quality: (row.quality as string | null) ?? null,
      days_since_harvest: (row.days_since_harvest as number | null) ?? null,
      loan_interest: (row.loan_interest as string | null) ?? null,
      created_at: String(row.created_at),
      farmer_phone_masked: maskPhone(farmer?.phone),
    }
  })
  return { rows, page, hasMore: all.length > pageSize }
}

/** Open requests for the map page, without phone or debt columns. */
export async function listMapRequests({
  fpoId,
  limit,
}: {
  fpoId: string
  limit: number
}): Promise<DashboardMapRequest[]> {
  const supabase = await getRequestClient()
  const { data, error } = await supabase
    .from("sale_requests")
    .select(`id, quantity_qtl, crops (name_en, name_kn), farmers (villages (name))`)
    .eq("fpo_id", fpoId)
    .eq("status", "open")
    .order("created_at", { ascending: false })
    .limit(limit)
  if (error) throw error

  return ((data ?? []) as Record<string, unknown>[]).map((row) => {
    const crops = one(row.crops as Embedded<CropEmbed>)
    const farmer = one(row.farmers as Embedded<{ villages?: Embedded<{ name?: string }> }>)
    return {
      id: String(row.id),
      crop_name_en: crops?.name_en ?? "",
      crop_name_kn: crops?.name_kn ?? "",
      quantity_qtl: Number(row.quantity_qtl),
      village_name: one(farmer?.villages)?.name ?? "",
    }
  })
}

/** List pools for an FPO. */
export async function listPools({ fpoId }: { fpoId: string }): Promise<DashboardPool[]> {
  const supabase = await getRequestClient()
  const { data, error } = await supabase
    .from("pools")
    .select(
      `id, type, total_qtl, status, pickup_date, pickup_place, vehicle_note,
       created_at, mandis (name), pool_members (count)`
    )
    .eq("fpo_id", fpoId)
    .order("created_at", { ascending: false })
  if (error) throw error

  return ((data ?? []) as Record<string, unknown>[]).map((row) => {
    const mandi = one(row.mandis as Embedded<{ name?: string }>)
    const count = one(row.pool_members as Embedded<{ count?: number }>)
    return {
      id: String(row.id),
      type: String(row.type),
      total_qtl: Number(row.total_qtl),
      status: String(row.status),
      pickup_date: (row.pickup_date as string | null) ?? null,
      pickup_place: (row.pickup_place as string | null) ?? null,
      vehicle_note: (row.vehicle_note as string | null) ?? null,
      created_at: String(row.created_at),
      member_count: Number(count?.count ?? 0),
      target_mandi_name: mandi?.name ?? null,
    }
  })
}

/** A single pool with members; pool and members are fetched in parallel. */
export async function getPoolWithMembers({
  poolId,
  fpoId,
}: {
  poolId: string
  fpoId: string
}): Promise<DashboardPoolDetail | null> {
  const supabase = await getRequestClient()
  const [poolRes, membersRes] = await Promise.all([
    supabase
      .from("pools")
      .select("id, type, total_qtl, status, pickup_date, pickup_place, vehicle_note, mandis (name, location), warehouses (name)")
      .eq("id", poolId)
      .eq("fpo_id", fpoId)
      .maybeSingle(),
    supabase
      .from("pool_members")
      .select(
        `id, response, responded_at,
         sale_requests (id, quantity_qtl, farmers (phone, villages (name, location)))`
      )
      .eq("pool_id", poolId),
  ])

  const pool = poolRes.data as Record<string, unknown> | null
  if (poolRes.error || !pool) return null

  const mandi = one(pool.mandis as Embedded<{ name?: string; location?: unknown }>)
  const warehouse = one(pool.warehouses as Embedded<{ name?: string }>)
  const formattedPool: DashboardPoolDetail["pool"] = {
    id: String(pool.id),
    type: String(pool.type),
    total_qtl: Number(pool.total_qtl),
    status: String(pool.status),
    pickup_date: (pool.pickup_date as string | null) ?? null,
    pickup_place: (pool.pickup_place as string | null) ?? null,
    vehicle_note: (pool.vehicle_note as string | null) ?? null,
    target_mandi_name: mandi?.name ?? null,
    target_warehouse_name: warehouse?.name ?? null,
    target_mandi_point: parsePoint(mandi?.location),
  }

  if (membersRes.error) {
    return { pool: formattedPool, members: [], membersError: membersRes.error.message }
  }

  const members = ((membersRes.data ?? []) as Record<string, unknown>[]).map((m) => {
    const sr = one(
      m.sale_requests as Embedded<{ id?: string; quantity_qtl?: number; farmers?: Embedded<FarmerEmbed> }>
    )
    const farmer = one(sr?.farmers)
    return {
      id: String(m.id),
      response: String(m.response),
      responded_at: (m.responded_at as string | null) ?? null,
      sale_request_id: sr?.id ? String(sr.id) : null,
      quantity_qtl: Number(sr?.quantity_qtl ?? 0),
      farmer_phone_masked: maskPhone(farmer?.phone),
      village_name: one(farmer?.villages)?.name ?? "",
      village_point: parsePoint(one(farmer?.villages)?.location),
    }
  })

  return { pool: formattedPool, members, membersError: null }
}

/** Row shape of the latest_prices view (migration 0006). */
interface LatestPriceRow {
  mandi_id: string
  crop_id: string
  modal_price: number | string
  price_date: string
  mandi_name: string | null
  district: string | null
  crop_name_en: string | null
  crop_name_kn: string | null
}

/**
 * Latest price per mandi/crop with staleness badge. Reads the latest_prices
 * view (distinct on in SQL), so the full price history is never fetched.
 */
export async function listLatestPrices(): Promise<DashboardPrice[]> {
  const supabase = await getRequestClient()
  const { data, error } = await supabase
    .from("latest_prices")
    .select(
      "mandi_id, crop_id, modal_price, price_date, mandi_name, district, crop_name_en, crop_name_kn"
    )
    .order("mandi_name", { ascending: true })
  if (error) throw error
  const rows = (data ?? []) as LatestPriceRow[]

  const todayStr = kolkataDate(new Date())
  const todayUtc = Date.parse(`${todayStr}T00:00:00Z`)

  return rows.map((row) => {
    const priceUtc = Date.parse(`${row.price_date}T00:00:00Z`)
    const ageDays = Math.max(0, Math.round((todayUtc - priceUtc) / MS_PER_DAY))
    return {
      mandi_id: row.mandi_id,
      mandi_name: row.mandi_name ?? "",
      district: row.district ?? "",
      crop_id: row.crop_id,
      crop_name_en: row.crop_name_en ?? "",
      crop_name_kn: row.crop_name_kn ?? "",
      modal_price: Number(row.modal_price),
      price_date: row.price_date,
      price_age_days: ageDays,
      is_stale: ageDays > CALC_CONFIG.PRICE_STALE_DAYS,
    }
  })
}

/** 12-month low / median / high modal price for one mandi + crop (₹/qtl). */
export interface PriceSwing {
  lowRsPerQtl: number
  medianRsPerQtl: number
  highRsPerQtl: number
  priceDays: number
}

/**
 * 12-month price swing per mandi/crop, keyed `${mandi_id}|${crop_id}`.
 * Aggregated in SQL by the price_swing_12m view (one row per pair).
 */
export async function listPriceSwings(): Promise<Map<string, PriceSwing>> {
  const out = new Map<string, PriceSwing>()
  const supabase = await getRequestClient()
  const { data, error } = await supabase
    .from("price_swing_12m")
    .select("mandi_id, crop_id, low_price, median_price, high_price, price_days")
  if (error) return out
  for (const row of data ?? []) {
    if (!row.mandi_id || !row.crop_id || row.low_price === null || row.high_price === null) continue
    out.set(`${row.mandi_id}|${row.crop_id}`, {
      lowRsPerQtl: Number(row.low_price),
      medianRsPerQtl: Number(row.median_price),
      highRsPerQtl: Number(row.high_price),
      priceDays: Number(row.price_days),
    })
  }
  return out
}

export interface DashboardOverview {
  saleWeek: string
  openThisWeek: number
  poolInterestThisWeek: number
  poolsAwaitingConfirm: number
  poolsConfirmed: number
}

/**
 * Headline counts for the operator's FPO. Head-only count queries, so the
 * row limit never applies; RLS scopes every count to the operator's FPO.
 */
export async function getOverview({ fpoId }: { fpoId: string }): Promise<DashboardOverview> {
  const supabase = await getRequestClient()
  const saleWeek = kolkataSaleWeek(new Date())
  const count = async (q: PromiseLike<{ count: number | null; error: unknown }>) => {
    const { count: n, error } = await q
    if (error) throw error
    return n ?? 0
  }
  const requests = () =>
    supabase.from("sale_requests").select("id", { count: "exact", head: true }).eq("fpo_id", fpoId).eq("sale_week", saleWeek).eq("status", "open")
  const pools = () => supabase.from("pools").select("id", { count: "exact", head: true }).eq("fpo_id", fpoId)
  const [openThisWeek, poolInterestThisWeek, poolsAwaitingConfirm, poolsConfirmed] = await Promise.all([
    count(requests()),
    count(requests().eq("pool_interest", true)),
    count(pools().eq("status", "proposed")),
    count(pools().in("status", ["confirming", "confirmed"])),
  ])
  return { saleWeek, openThisWeek, poolInterestThisWeek, poolsAwaitingConfirm, poolsConfirmed }
}
