import { NextResponse } from "next/server"
import { z } from "zod"
import { bolnaSecretFromRequest, checkBolnaSecret } from "@/lib/auth"
import { createServiceClient } from "@/lib/supabase/server"
import { maskPhone } from "@/lib/data/mask"
import { findMemberByCallId } from "@/lib/pooling/db"
import { recordMemberResponse } from "@/lib/pooling/respond"

const executionId = z.string().trim().min(1).max(200)
const duration = z.coerce.number().min(0).transform(Math.round).nullish()
const terminalStatuses = new Set([
  "completed", "canceled", "failed", "stopped", "error", "balance-low", "busy", "no-answer",
])

const callCompleteSchema = z.object({
  execution_id: executionId.optional(),
  id: z.union([executionId, z.number().int().nonnegative().transform(String)]).optional(),
  status: z.string().max(100).optional(),
  conversation_duration: duration,
  extracted_data: z
    .object({
      pool_interest: z.enum(["yes", "no", "not_asked"]).optional(),
      call_outcome: z.string().max(100).optional(),
    })
    .nullish(),
  telephony_data: z
    .object({
      to_number: z.string().max(32).optional(),
      from_number: z.string().max(32).optional(),
      duration,
    })
    .nullish(),
}).refine((body) => body.execution_id !== undefined || body.id !== undefined)

export const runtime = "nodejs"

export async function POST(req: Request) {
  // Post-call webhook URL carries ?token= (VOICE_AGENT.md §3), header also accepted.
  const secret = bolnaSecretFromRequest(req, { allowQueryToken: true })
  if (!checkBolnaSecret(secret, process.env.BOLNA_TOOL_SECRET)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 })
  }

  let body: z.infer<typeof callCompleteSchema>
  try {
    body = callCompleteSchema.parse(await req.json())
  } catch {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 })
  }

  if (body.status && !terminalStatuses.has(body.status)) {
    return NextResponse.json({ ok: true })
  }
  const callId = body.execution_id ?? body.id!
  const { extracted_data, telephony_data } = body
  const supabase = createServiceClient()

  // 1. Pool-confirmation call: a member still pending becomes no_answer.
  const { data: member, error: memberError } = await findMemberByCallId(supabase, callId)
  if (memberError) {
    return NextResponse.json({ error: "db_query_failed" }, { status: 500 })
  }
  if (member) {
    const result = await recordMemberResponse(supabase, member.id, "no_answer")
    if (result.kind === "error") {
      return NextResponse.json({ error: result.error }, { status: 500 })
    }
    return NextResponse.json({ ok: true })
  }

  // 2. Advice call: find sale_requests by call_id = execution_id.
  const { data: existing, error: findError } = await supabase
    .from("sale_requests")
    .select("id")
    .eq("call_id", callId)
    .maybeSingle()
  if (findError) {
    return NextResponse.json({ error: "db_query_failed" }, { status: 500 })
  }

  if (!existing) {
    // Unknown execution id: Bolna retries are harmless.
    console.warn(
      `call-complete: unknown execution id (to ${maskPhone(telephony_data?.to_number)})`
    )
    return NextResponse.json({ ok: true })
  }

  const updates: { pool_interest?: boolean | null; call_duration_s?: number } = {}
  if (extracted_data?.pool_interest !== undefined) {
    const pi = extracted_data.pool_interest
    updates.pool_interest = pi === "yes" ? true : pi === "no" ? false : null
  }
  const durationSeconds = body.conversation_duration ?? telephony_data?.duration
  if (durationSeconds != null) {
    updates.call_duration_s = durationSeconds
  }

  if (Object.keys(updates).length > 0) {
    const { error } = await supabase.from("sale_requests").update(updates).eq("id", existing.id)
    if (error) {
      return NextResponse.json({ error: "db_update_failed" }, { status: 500 })
    }
  }

  return NextResponse.json({ ok: true })
}
