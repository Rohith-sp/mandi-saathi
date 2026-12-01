import "server-only"

import { Twilio } from "twilio"
import { maskPhone } from "../data/mask"
import { createServiceClient } from "../supabase/server"

/**
 * Twilio SMS client. Sends advice and pool-confirmation SMS.
 * SMS failure never fails the caller: errors are caught, logged to sms_log,
 * and the call continues.
 */

let twilioClient: Twilio | null = null

function getTwilioClient(): Twilio | null {
  if (twilioClient) return twilioClient
  const sid = process.env.TWILIO_SID
  const token = process.env.TWILIO_TOKEN
  if (!sid || !token) return null
  twilioClient = new Twilio(sid, token)
  return twilioClient
}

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
  kind: "advice" | "pool_confirm"
  farmerId?: string
  supabase: ReturnType<typeof createServiceClient>
}): Promise<SmsResult> {
  const client = getTwilioClient()
  const from = process.env.TWILIO_FROM
  const testPhone = process.env.TEST_PHONE

  // Fallback to TEST_PHONE only when the caller phone is missing (TASKS T1.5,
  // VOICE_AGENT §2). Never fall back to, or send to, our own sender number.
  if (!to && testPhone) {
    console.warn("SMS: caller phone missing, using TEST_PHONE")
  }
  const target = to || testPhone
  if (!client || !from || !target) {
    await logSmsFailure({ supabase, farmerId, kind, error: "sms_not_configured" })
    return { queued: false, error: "sms_not_configured" }
  }
  if (normalizePhone(target) === normalizePhone(from)) {
    await logSmsFailure({ supabase, farmerId, kind, error: "sms_to_own_number" })
    return { queued: false, error: "sms_to_own_number" }
  }

  try {
    const msg = await client.messages.create({
      body,
      from,
      to: target,
    })

    await supabase.from("sms_log").insert({
      farmer_id: farmerId ?? null,
      kind,
      provider_id: msg.sid,
      status: "queued",
    })

    return { queued: true, providerId: msg.sid }
  } catch (err) {
    // Twilio error messages can contain the phone number: store and log only
    // the error code / HTTP status.
    const errorCode = twilioErrorCode(err)
    await logSmsFailure({ supabase, farmerId, kind, error: errorCode })
    console.error(`SMS failed to ${maskPhone(target)}: ${errorCode}`)
    return { queued: false, error: "sms_send_failed" }
  }
}

function normalizePhone(phone: string): string {
  return phone.replace(/[^\d]/g, "")
}

/** Code-only description of a Twilio error, e.g. "twilio_21211_status_400". */
export function twilioErrorCode(err: unknown): string {
  if (!err || typeof err !== "object") return "unknown_sms_error"
  const { code, status } = err as { code?: unknown; status?: unknown }
  const parts: string[] = []
  if (typeof code === "number" || (typeof code === "string" && /^\w{1,20}$/.test(code))) {
    parts.push(`twilio_${code}`)
  }
  if (typeof status === "number") parts.push(`status_${status}`)
  return parts.length ? parts.join("_") : "unknown_sms_error"
}

async function logSmsFailure(inputs: {
  supabase: ReturnType<typeof createServiceClient>
  farmerId?: string
  kind: "advice" | "pool_confirm"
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
