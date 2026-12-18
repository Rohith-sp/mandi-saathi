import "server-only"

import type { Db } from "../supabase/service"

/**
 * Poll the SMS Gate for the state of recent messages and update sms_log.
 * GET {base}/messages/{id} -> { id, state, reason? } with state one of
 * Pending | Processed | Sent | Delivered | Failed (docs.sms-gate.app,
 * features/status-tracking). Never throws: one bad row never stops the batch.
 */

const DEFAULT_GATEWAY_URL = "https://api.sms-gate.app/3rdparty/v1"
const CHECK_TIMEOUT_MS = 6000
export const STATUS_BATCH_SIZE = 50
export const STATUS_WINDOW_HOURS = 48

export type SmsLogStatus = "queued" | "sent" | "delivered" | "failed"

/** Map a gateway state to an sms_log status. Unknown or in-flight stays queued. */
export function mapGatewayState(state: unknown): SmsLogStatus {
  switch (typeof state === "string" ? state.toLowerCase() : "") {
    case "sent":
      return "sent"
    case "delivered":
      return "delivered"
    case "failed":
    case "cancelled":
      return "failed"
    default:
      return "queued"
  }
}

export interface SmsStatusResult {
  checked: number
  updated: number
  errors: number
}

export async function refreshSmsStatuses({
  supabase,
  now = new Date(),
  fetchImpl = fetch,
}: {
  supabase: Db
  now?: Date
  fetchImpl?: typeof fetch
}): Promise<SmsStatusResult> {
  const result: SmsStatusResult = { checked: 0, updated: 0, errors: 0 }
  const user = process.env.SMS_GATEWAY_USER
  const password = process.env.SMS_GATEWAY_PASSWORD
  if (!user || !password) return result
  const baseUrl = (process.env.SMS_GATEWAY_URL || DEFAULT_GATEWAY_URL).replace(/\/+$/, "")
  const auth = `Basic ${Buffer.from(`${user}:${password}`).toString("base64")}`

  const since = new Date(now.getTime() - STATUS_WINDOW_HOURS * 3600_000).toISOString()
  const { data: rows, error } = await supabase
    .from("sms_log")
    .select("id, provider_id, status")
    .in("status", ["queued", "sent"])
    .not("provider_id", "is", null)
    .gte("created_at", since)
    .order("created_at", { ascending: true })
    .limit(STATUS_BATCH_SIZE)
  if (error || !rows) {
    result.errors++
    return result
  }

  for (const row of rows) {
    result.checked++
    try {
      const res = await fetchImpl(`${baseUrl}/messages/${encodeURIComponent(row.provider_id as string)}`, {
        headers: { Authorization: auth },
        signal: AbortSignal.timeout(CHECK_TIMEOUT_MS),
        cache: "no-store",
      })
      if (!res.ok) {
        result.errors++
        continue
      }
      const data = (await res.json().catch(() => null)) as { state?: unknown } | null
      const status = mapGatewayState(data?.state)
      const checkedAt = now.toISOString()
      const patch: {
        last_checked_at: string
        status?: string
        delivered_at?: string
        error?: string
      } = { last_checked_at: checkedAt }
      if (status !== row.status && status !== "queued") patch.status = status
      if (status === "delivered") patch.delivered_at = checkedAt
      if (status === "failed") patch.error = "gateway_state_failed"
      // delivered_at/last_checked_at reach generated types after `npm run db:types`
      // runs against a DB with migration 0022; until then the cast is needed.
      const { error: upErr } = await supabase
        .from("sms_log")
        .update(patch as never)
        .eq("id", row.id)
      if (upErr) result.errors++
      else if (patch.status) result.updated++
    } catch {
      result.errors++
    }
  }
  return result
}
