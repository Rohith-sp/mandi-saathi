import "server-only"

import type { SupabaseClient } from "@supabase/supabase-js"
import type { PoolingMandiPrice, PoolingRequest, PoolingWarehouse } from "./group"

/**
 * Typed wrappers for the SQL functions and columns added in
 * supabase/migrations/0004_pooling_atomic.sql. Each call casts its untyped
 * result to a narrow row type.
 * TODO: regenerate types after applying 0004 (npm run db:types) and drop the casts.
 */

interface DbError {
  message: string
  code?: string
}
interface DbResult<T> {
  data: T | null
  error: DbError | null
}

interface CandidateRow {
  id: string
  fpo_id: string | null
  crop_id: string
  quantity_qtl: number | string
  lat: number
  lng: number
  sale_week: string
  pool_interest: boolean | null
}

interface MandiPriceRow {
  mandi_id: string
  mandi_name: string
  crop_id: string
  lat: number
  lng: number
  modal_price: number | string
  price_date: string
  price_age_days: number
  commission_pct: number | string | null
}

interface WarehouseRow {
  id: string
  name: string
  lat: number
  lng: number
  wdra_registered: boolean
  charge_per_qtl_month: number | string | null
}

// TODO: regenerate types after applying 0004
export async function rpcPoolingCandidates(
  supabase: SupabaseClient
): Promise<DbResult<PoolingRequest[]>> {
  const res = (await supabase.rpc("pooling_candidates")) as unknown as DbResult<CandidateRow[]>
  if (res.error) return { data: null, error: res.error }
  return {
    data: (res.data ?? []).map((r) => ({
      id: r.id,
      fpoId: r.fpo_id,
      cropId: r.crop_id,
      quantityQtls: Number(r.quantity_qtl),
      lat: Number(r.lat),
      lng: Number(r.lng),
      saleWeek: r.sale_week,
      poolInterest: r.pool_interest,
    })),
    error: null,
  }
}

// TODO: regenerate types after applying 0004
export async function rpcPoolingMandiPrices(
  supabase: SupabaseClient,
  cropIds: string[],
  staleDays: number
): Promise<DbResult<PoolingMandiPrice[]>> {
  const res = (await supabase.rpc("pooling_mandi_prices", {
    p_crop_ids: cropIds,
    p_stale_days: staleDays,
  })) as unknown as DbResult<MandiPriceRow[]>
  if (res.error) return { data: null, error: res.error }
  return {
    data: (res.data ?? []).map((r) => ({
      mandiId: r.mandi_id,
      name: r.mandi_name,
      cropId: r.crop_id,
      lat: Number(r.lat),
      lng: Number(r.lng),
      priceRsPerQtl: Number(r.modal_price),
      priceAgeDays: Number(r.price_age_days),
      commissionPct: r.commission_pct === null ? null : Number(r.commission_pct),
    })),
    error: null,
  }
}

// TODO: regenerate types after applying 0004
export async function rpcPoolingWarehouses(
  supabase: SupabaseClient
): Promise<DbResult<PoolingWarehouse[]>> {
  const res = (await supabase.rpc("pooling_warehouses")) as unknown as DbResult<WarehouseRow[]>
  if (res.error) return { data: null, error: res.error }
  return {
    data: (res.data ?? []).map((w) => ({
      id: w.id,
      name: w.name,
      lat: Number(w.lat),
      lng: Number(w.lng),
      wdraRegistered: w.wdra_registered,
      chargePerQtPerMonth:
        w.charge_per_qtl_month === null ? undefined : Number(w.charge_per_qtl_month),
    })),
    error: null,
  }
}

// TODO: regenerate types after applying 0004
export async function rpcCreatePoolAtomic(
  supabase: SupabaseClient,
  args: {
    p_fpo_id: string | null
    p_crop_id: string
    p_type: "truck" | "warehouse"
    p_target_mandi_id: string | null
    p_target_warehouse_id: string | null
    p_total_qtl: number
    p_sale_week: string
    p_member_ids: string[]
  }
): Promise<DbResult<string>> {
  // Returns the new pool id, or null when the pool was skipped.
  return (await supabase.rpc("create_pool_atomic", args)) as unknown as DbResult<string>
}

// TODO: regenerate types after applying 0004
export async function updateMemberCall(
  supabase: SupabaseClient,
  memberId: string,
  fields: { bolna_call_id: string | null; call_status: "started" | "failed" }
): Promise<DbError | null> {
  const res = (await supabase
    .from("pool_members")
    .update(fields)
    .eq("id", memberId)) as unknown as DbResult<null>
  return res.error
}

// TODO: regenerate types after applying 0004
export async function findMemberByCallId(
  supabase: SupabaseClient,
  bolnaCallId: string
): Promise<DbResult<{ id: string }>> {
  return (await supabase
    .from("pool_members")
    .select("id")
    .eq("bolna_call_id", bolnaCallId)
    .maybeSingle()) as unknown as DbResult<{ id: string }>
}
