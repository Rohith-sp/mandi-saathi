import "server-only"

import { maskPhone } from "../data/mask"
import { createServiceClient } from "../supabase/server"

/**
 * SMS client for the local Android SMS gateway (SMS Gate, sms-gate.app, cloud
 * mode). Sends advice and pool-confirmation SMS from the gateway phone's SIM.
 * SMS failure never fails the caller: errors are caught, logged to sms_log,
 * and the call continues. sms_log never stores the message body.
 */

const DEFAULT_GATEWAY_URL = "https://api.sms-gate.app/3rdparty/v1"
const SEND_TIMEOUT_MS = 8000

export interface SmsResult {
  queued: boolean
  providerId?: string
  error?: string
}

/**
 * Send an SMS. On failure, writes to sms_log and returns { queued: false }.
 * Never throws.
 */
export async function sendSms({
  to,
  body,
  kind,
  farmerId,
  supabase,
}: {
  to: string
  body: string
  kind: "advice" | "pool_confirm" | "loan" | "weather" | "loan_details"
  farmerId?: string
  supabase: ReturnType<typeof createServiceClient>
}): Promise<SmsResult> {
  const baseUrl = (process.env.SMS_GATEWAY_URL || DEFAULT_GATEWAY_URL).replace(/\/+$/, "")
  const user = process.env.SMS_GATEWAY_USER
  const password = process.env.SMS_GATEWAY_PASSWORD
  const testPhone = process.env.TEST_PHONE

  // Fallback to TEST_PHONE only when the caller phone is missing (TASKS T1.5,
  // VOICE_AGENT §2).
  if (!to && testPhone) {
    console.warn("SMS: caller phone missing, using TEST_PHONE")
  }
  const target = toE164India(to || testPhone || "")
  if (!user || !password || !target) {
    await logSmsFailure({ supabase, farmerId, kind, error: "sms_not_configured" })
    return { queued: false, error: "sms_not_configured" }
  }

  try {
    const res = await fetch(`${baseUrl}/messages`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Basic ${Buffer.from(`${user}:${password}`).toString("base64")}`,
      },
      body: JSON.stringify({
        textMessage: { text: body },
        phoneNumbers: [target],
        withDeliveryReport: true,
      }),
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
      cache: "no-store",
    })
    if (!res.ok) {
      const errorCode = `gateway_status_${res.status}`
      await logSmsFailure({ supabase, farmerId, kind, error: errorCode })
      console.error(`SMS failed to ${maskPhone(target)}: ${errorCode}`)
      return { queued: false, error: "sms_send_failed" }
    }

    const data = (await res.json().catch(() => null)) as { id?: unknown } | null
    const providerId = typeof data?.id === "string" ? data.id : undefined
    await supabase.from("sms_log").insert({
      farmer_id: farmerId ?? null,
      kind,
      provider_id: providerId ?? null,
      status: "queued",
    })
    return { queued: true, providerId }
  } catch (err) {
    // Never log the message or the full number; only the error class.
    const errorCode = gatewayErrorCode(err)
    await logSmsFailure({ supabase, farmerId, kind, error: errorCode })
    console.error(`SMS failed to ${maskPhone(target)}: ${errorCode}`)
    return { queued: false, error: "sms_send_failed" }
  }
}

/**
 * Normalise an Indian mobile number to E.164 (+91XXXXXXXXXX). Accepts
 * "98XXXXXXXX", "098XXXXXXXX", "9198XXXXXXXX" and "+91 98XXX XXXXX".
 * Returns "" for anything that is not a 10-digit Indian mobile number.
 */
export function toE164India(phone: string): string {
  let digits = phone.replace(/\D/g, "")
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2)
  else if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1)
  return /^[6-9]\d{9}$/.test(digits) ? `+91${digits}` : ""
}

/** Code-only description of a send error, e.g. "gateway_timeout". */
export function gatewayErrorCode(err: unknown): string {
  const name = err && typeof err === "object" ? (err as { name?: unknown }).name : undefined
  if (name === "TimeoutError" || name === "AbortError") return "gateway_timeout"
  if (err instanceof TypeError) return "gateway_network_error"
  return "unknown_sms_error"
}

async function logSmsFailure(inputs: {
  supabase: ReturnType<typeof createServiceClient>
  farmerId?: string
  kind: "advice" | "pool_confirm" | "loan" | "weather" | "loan_details"
  error: string
}): Promise<void> {
  try {
    await inputs.supabase.from("sms_log").insert({
      farmer_id: inputs.farmerId ?? null,
      kind: inputs.kind,
      provider_id: null,
      status: "failed",
      error: inputs.error,
    })
  } catch {
    // If we can't even log, there's nothing more to do
  }
}
