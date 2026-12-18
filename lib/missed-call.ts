import "server-only"

import { bolnaOutboundCall } from "./bolna/client"
import { maskPhone } from "./data/mask"
import { createServiceClient } from "./supabase/server"
import { toE164India } from "./sms/client"

/** Abuse limits. Every accepted callback costs Bolna minutes. */
export const MISSED_CALL_LIMITS = {
  cooldownMinutes: 10,
  maxPerPhonePerDay: 3,
  maxTotalPerDay: 100,
} as const

// Field names used by the providers we may sit behind: Exotel (CallFrom), Twilio (From),
// Knowlarity (customer_number), and our own gateway-phone relay (phone).
const CALLER_KEYS = [
  "phone", "CallFrom", "From", "from", "caller", "caller_id", "caller_number",
  "customer_number", "number", "mobile",
] as const

/**
 * Read the caller's number from a JSON body, a form body, or the query string,
 * whichever the provider uses. Returns E.164, or "" when no valid Indian mobile is found.
 */
export async function callerFromRequest(req: Request): Promise<string> {
  const sources: Array<{ get(key: string): unknown }> = [new URL(req.url).searchParams]
  const type = req.headers.get("content-type") ?? ""
  try {
    if (type.includes("application/json")) {
      const json: unknown = await req.json()
      if (json && typeof json === "object") {
        const record = json as Record<string, unknown>
        sources.unshift({ get: (key) => record[key] })
      }
    } else if (type.includes("application/x-www-form-urlencoded") || type.includes("multipart/form-data")) {
      sources.unshift(await req.formData())
    }
  } catch {
    // Unreadable body: fall back to the query string alone.
  }
  for (const source of sources) {
    for (const key of CALLER_KEYS) {
      const value = source.get(key)
      if (typeof value === "string" && value) {
        const phone = toE164India(value)
        if (phone) return phone
      }
    }
  }
  return ""
}

export type MissedCallResult = "placed" | "ignored" | "failed"

/**
 * Apply the abuse limits, then ask Bolna to call the farmer back.
 * "ignored" = inside the cooldown or over a daily cap. Never throws.
 */
export async function callBackMissedCaller(phone: string): Promise<MissedCallResult> {
  const agentId = process.env.BOLNA_ADVICE_AGENT_ID
  if (!agentId) {
    console.error("missed-call: BOLNA_ADVICE_AGENT_ID not configured")
    return "failed"
  }
  try {
    const supabase = createServiceClient()
    const { data: claimId, error } = await supabase.rpc("claim_missed_call", {
      p_phone: phone,
      p_cooldown_minutes: MISSED_CALL_LIMITS.cooldownMinutes,
      p_max_per_phone_per_day: MISSED_CALL_LIMITS.maxPerPhonePerDay,
      p_max_total_per_day: MISSED_CALL_LIMITS.maxTotalPerDay,
    })
    if (error) {
      console.error(`missed-call: claim failed for ${maskPhone(phone)}`)
      return "failed"
    }
    if (!claimId) return "ignored"

    const result = await bolnaOutboundCall({
      agentId,
      recipientPhoneNumber: phone,
      userData: { caller_phone: phone },
    })
    await supabase
      .from("missed_calls")
      .update({ status: result.success ? "placed" : "failed", call_id: result.callId ?? null })
      .eq("id", claimId)
    // status 'failed' releases the claim: claim_missed_call ignores failed rows (migration 0021).
    if (!result.success) console.error(`missed-call: Bolna call failed for ${maskPhone(phone)}: ${result.error}`)
    return result.success ? "placed" : "failed"
  } catch {
    console.error(`missed-call: unexpected error for ${maskPhone(phone)}`)
    return "failed"
  }
}
