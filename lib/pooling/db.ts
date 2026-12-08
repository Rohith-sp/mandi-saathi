import "server-only"

import type { Db } from "@/lib/supabase/service"
import type { Database } from "@/lib/supabase/types"
import type { PoolingMandiPrice, PoolingRequest, PoolingWarehouse } from "./group"

/**
 * Typed wrappers for the SQL functions and columns added in
 * supabase/migrations/0004_pooling_atomic.sql. Row types come from the
 * generated lib/supabase/types.ts; these map them to camelCase domain types.
 */

type CreatePoolArgs = Database["public"]["Functions"]["create_pool_atomic"]["Args"]

interface DbError {
  message: string
  code?: string
}
interface DbResult<T> {
  data: T | null
  error: DbError | null
}




export async function rpcPoolingCandidates(
  supabase: Db
): Promise<DbResult<PoolingRequest[]>> {
  const res = await supabase.rpc("pooling_candidates")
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

export async function rpcPoolingMandiPrices(
  supabase: Db,
  cropIds: string[],
  staleDays: number
): Promise<DbResult<PoolingMandiPrice[]>> {
  const res = await supabase.rpc("pooling_mandi_prices", {
    p_crop_ids: cropIds,
    p_stale_days: staleDays,
  })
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

export async function rpcPoolingWarehouses(
  supabase: Db
): Promise<DbResult<PoolingWarehouse[]>> {
  const res = await supabase.rpc("pooling_warehouses")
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

export async function rpcCreatePoolAtomic(
  supabase: Db,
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
  // The type generator marks every argument without a SQL default as non-null,
  // but create_pool_atomic accepts null for p_fpo_id and the target ids
  // (pools.fpo_id is nullable). Only the argument type is widened here.
  return await supabase.rpc("create_pool_atomic", args as CreatePoolArgs)
}

export async function updateMemberCall(
  supabase: Db,
  memberId: string,
  fields: { bolna_call_id: string | null; call_status: "started" | "failed" }
): Promise<DbError | null> {
  const res = await supabase.from("pool_members").update(fields).eq("id", memberId)
  return res.error
}

export async function findMemberByCallId(
  supabase: Db,
  bolnaCallId: string
): Promise<DbResult<{ id: string }>> {
  return await supabase
    .from("pool_members")
    .select("id")
    .eq("bolna_call_id", bolnaCallId)
    .maybeSingle()
}
