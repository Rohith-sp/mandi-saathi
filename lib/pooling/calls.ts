import "server-only"

import type { SupabaseClient } from "@supabase/supabase-js"
import { bolnaOutboundCall } from "../bolna/client"
import { maskPhone } from "../data/mask"
import { updateMemberCall } from "./db"
import { recordMemberResponse } from "./respond"

// Bolna outbound rate limit: 1 call/second (API.md, POST /api/pools/[id]/confirm).
export const CALL_INTERVAL_MS = 1000

export interface ConfirmationMember {
  memberId: string
  phone: string | null
  quantityQtl: number | null
}

/**
 * Place one pool-confirmation call per member, 1 per second (no wait after the
 * last call). Records the Bolna execution id and call result on pool_members.
 * A member whose call cannot be started is set to no_answer so the pool can
 * still reach confirmed/cancelled.
 */
export async function startConfirmationCalls(inputs: {
  supabase: SupabaseClient
  agentId: string
  poolId: string
  cropId: string
  cropKn: string | null
  pickupDate: string
  pickupPlace: string
  vehicleNote: string | null
  members: ConfirmationMember[]
  sleep?: (ms: number) => Promise<void>
}): Promise<{ started: number; failed: number }> {
  const { supabase, members } = inputs
  const sleep = inputs.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)))
  let started = 0
  let failed = 0

  for (let i = 0; i < members.length; i++) {
    const m = members[i]
    let callId: string | null = null
    let ok = false

    if (m.phone) {
      const result = await bolnaOutboundCall({
        agentId: inputs.agentId,
        recipientPhoneNumber: m.phone,
        userData: {
          pool_member_id: m.memberId,
          pool_id: inputs.poolId,
          crop_id: inputs.cropId,
          crop_kn: inputs.cropKn,
          quantity_qtl: m.quantityQtl,
          pickup_date: inputs.pickupDate,
          pickup_place: inputs.pickupPlace,
          vehicle_note: inputs.vehicleNote,
        },
      })
      ok = result.success
      callId = result.callId ?? null
      if (!ok) console.error(`pool call failed to ${maskPhone(m.phone)}`)
      else if (!callId) console.warn(`pool call to ${maskPhone(m.phone)} returned no execution id`)
    }

    const writeError = await updateMemberCall(supabase, m.memberId, {
      bolna_call_id: callId,
      call_status: ok ? "started" : "failed",
    })
    if (writeError) console.error(`pool_members call update failed: ${writeError.code ?? "unknown"}`)

    if (ok) {
      started++
    } else {
      failed++
      await recordMemberResponse(supabase, m.memberId, "no_answer")
    }

    if (m.phone && i < members.length - 1) await sleep(CALL_INTERVAL_MS)
  }

  return { started, failed }
}
