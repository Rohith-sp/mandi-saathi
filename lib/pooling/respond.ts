import "server-only"

import type { SupabaseClient } from "@supabase/supabase-js"
import { nextPoolStatus, requestIdsToReopen, type FinalPoolStatus, type MemberResponse } from "./transition"

/**
 * Record a pool member's answer and run the pool status transition.
 * Shared by /api/bolna/pool-response (yes/no) and /api/bolna/call-complete
 * (no_answer).
 *
 * Idempotent: only a member still 'pending' in a pool that is 'confirming' is
 * changed. The pool update is guarded by status = 'confirming', so concurrent
 * last answers transition the pool once. Each statement commits before the
 * next read, so the last answer to commit always sees every response.
 */

export interface MemberDetails {
  id: string
  poolId: string
  saleRequestId: string
  farmerId: string | null
  phone: string | null
  cropId: string
  cropNameKn: string | null
  pickupDate: string | null
  pickupPlace: string | null
  vehicleNote: string | null
  warehouseName: string | null
}

export type RecordResult =
  | { kind: "not_found" }
  | { kind: "unchanged" }
  | { kind: "changed"; member: MemberDetails; poolStatus: FinalPoolStatus | null }
  | { kind: "error"; error: string }

type One<T> = T | T[] | null
function one<T>(x: One<T>): T | null {
  return Array.isArray(x) ? (x[0] ?? null) : x
}

interface MemberRow {
  id: string
  pool_id: string
  sale_request_id: string
  response: MemberResponse
  pools: One<{
    status: string
    crop_id: string
    pickup_date: string | null
    pickup_place: string | null
    vehicle_note: string | null
    crops: One<{ name_kn: string | null }>
    warehouses: One<{ name: string | null }>
  }>
  sale_requests: One<{ id: string; farmers: One<{ id: string; phone: string | null }> }>
}

export async function recordMemberResponse(
  supabase: SupabaseClient,
  memberId: string,
  answer: Exclude<MemberResponse, "pending">
): Promise<RecordResult> {
  const { data: row, error: readError } = await supabase
    .from("pool_members")
    .select(
      `id, pool_id, sale_request_id, response,
       pools (status, crop_id, pickup_date, pickup_place, vehicle_note,
              crops (name_kn), warehouses (name)),
       sale_requests (id, farmers (id, phone))`
    )
    .eq("id", memberId)
    .maybeSingle()
  if (readError) return { kind: "error", error: "db_query_failed" }
  if (!row) return { kind: "not_found" }

  const m = row as unknown as MemberRow
  const pool = one(m.pools)
  if (!pool || pool.status !== "confirming" || m.response !== "pending") {
    return { kind: "unchanged" }
  }

  const { data: updated, error: updateError } = await supabase
    .from("pool_members")
    .update({ response: answer, responded_at: new Date().toISOString() })
    .eq("id", memberId)
    .eq("response", "pending")
    .select("id")
  if (updateError) return { kind: "error", error: "db_update_failed" }
  if (!updated || updated.length === 0) return { kind: "unchanged" }

  const { data: all, error: allError } = await supabase
    .from("pool_members")
    .select("response, sale_request_id")
    .eq("pool_id", m.pool_id)
  if (allError) return { kind: "error", error: "db_query_failed" }
  const members = (all ?? []) as { response: MemberResponse; sale_request_id: string }[]

  let poolStatus: FinalPoolStatus | null = nextPoolStatus(members.map((x) => x.response))
  if (poolStatus) {
    const { data: moved, error: poolError } = await supabase
      .from("pools")
      .update({ status: poolStatus })
      .eq("id", m.pool_id)
      .eq("status", "confirming")
      .select("id")
    if (poolError) return { kind: "error", error: "db_update_failed" }
    if (!moved || moved.length === 0) poolStatus = null // another answer already moved it
  }

  const reopen = requestIdsToReopen({
    poolStatus,
    answeringRequestId: m.sale_request_id,
    answer,
    memberRequestIds: members.map((x) => x.sale_request_id),
  })
  if (reopen.length > 0) {
    const { error: reopenError } = await supabase
      .from("sale_requests")
      .update({ status: "open" })
      .in("id", reopen)
      .eq("status", "pooled")
    if (reopenError) return { kind: "error", error: "db_update_failed" }
  }

  const sr = one(m.sale_requests)
  const farmer = sr ? one(sr.farmers) : null
  return {
    kind: "changed",
    poolStatus,
    member: {
      id: m.id,
      poolId: m.pool_id,
      saleRequestId: m.sale_request_id,
      farmerId: farmer?.id ?? null,
      phone: farmer?.phone ?? null,
      cropId: pool.crop_id,
      cropNameKn: one(pool.crops)?.name_kn ?? null,
      pickupDate: pool.pickup_date,
      pickupPlace: pool.pickup_place,
      vehicleNote: pool.vehicle_note,
      warehouseName: one(pool.warehouses)?.name ?? null,
    },
  }
}
