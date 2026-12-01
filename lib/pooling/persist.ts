import "server-only"

import type { SupabaseClient } from "@supabase/supabase-js"
import type { ProposedPool } from "./group"
import { rpcCreatePoolAtomic } from "./db"

/**
 * Persist proposed pools. Each pool is created by one SQL call
 * (create_pool_atomic, migration 0004) that locks the member requests, inserts
 * the pool and its members and marks the requests pooled in one transaction.
 * A pool whose members are no longer all open (cron rerun, concurrent run) is
 * skipped by the database, so reruns are safe.
 */
export async function persistPools({
  supabase,
  pools,
}: {
  supabase: SupabaseClient
  pools: ProposedPool[]
}): Promise<{ created: number; skipped: number; failed: number }> {
  let created = 0
  let skipped = 0
  let failed = 0

  for (const p of pools) {
    if (p.memberIds.length === 0) {
      skipped++
      continue
    }

    const { data: poolId, error } = await rpcCreatePoolAtomic(supabase, {
      p_fpo_id: p.fpoId,
      p_crop_id: p.cropId,
      p_type: p.type,
      p_target_mandi_id: p.targetMandiId ?? null,
      p_target_warehouse_id: p.targetWarehouseId ?? null,
      p_total_qtl: p.totalQtls,
      p_sale_week: p.saleWeek,
      p_member_ids: p.memberIds,
    })

    if (error) {
      console.error(`create_pool_atomic failed: ${error.code ?? "unknown"}`)
      failed++
    } else if (poolId) {
      created++
    } else {
      skipped++
    }
  }

  return { created, skipped, failed }
}
