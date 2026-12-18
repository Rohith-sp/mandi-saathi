import { NextResponse } from "next/server"
import { z } from "zod"
import { bolnaSecretFromRequest, checkBolnaSecret } from "@/lib/auth"
import { createServiceClient } from "@/lib/supabase/server"
import { maskPhone } from "@/lib/data/mask"
import { findMemberByCallId } from "@/lib/pooling/db"
import { recordMemberResponse } from "@/lib/pooling/respond"
import { sendSms } from "@/lib/sms/client"
import { loanSmsTemplate } from "@/lib/sms/templates"

const executionId = z.string().trim().min(1).max(200)
const duration = z.coerce.number().min(0).transform(Math.round).nullish()
// LLM extractions are free text ("Yes", "no.", "not asked"). Normalise them, and drop
// anything unrecognised instead of rejecting the webhook and losing the duration.
const yesNo = z.preprocess((value) => {
  if (typeof value !== "string") return undefined
  const word = value.toLowerCase().replace(/[^a-z_ ]/g, "").trim().replace(/\s+/g, "_")
  return ["yes", "no", "not_asked"].includes(word) ? word : undefined
}, z.enum(["yes", "no", "not_asked"]).optional())
const poolInterest = yesNo
const loanInterest = yesNo
const callOutcome = z.preprocess(
  (value) => (typeof value === "string" ? value.trim().toLowerCase().slice(0, 100) : undefined),
  z.string().optional(),
)
// Bolna nests extractions by category, each value an object with the chosen answer
// in `objective` (or `subjective` for free text):
//   { all_result: { pool_interest: { objective: "yes", ... } } }
// Flatten that to { pool_interest: "yes" }. A flat { pool_interest: "yes" } also works.
const EXTRACTION_KEYS = ["pool_interest", "loan_interest", "call_outcome"] as const
function answerOf(value: unknown): unknown {
  if (value && typeof value === "object") {
    const v = value as { objective?: unknown; subjective?: unknown }
    return v.objective ?? v.subjective
  }
  return value
}
function flattenExtractions(data: unknown): unknown {
  if (!data || typeof data !== "object") return data
  const source = data as Record<string, unknown>
  const groups = [source, ...Object.values(source).filter(
    (v): v is Record<string, unknown> => !!v && typeof v === "object",
  )]
  const flat: Record<string, unknown> = {}
  for (const key of EXTRACTION_KEYS) {
    const group = groups.find((g) => key in g)
    if (group) flat[key] = answerOf(group[key])
  }
  return flat
}
const terminalStatuses = new Set([
  "completed", "canceled", "failed", "stopped", "error", "balance-low", "busy", "no-answer",
])

const callCompleteSchema = z.object({
  execution_id: executionId.optional(),
  id: z.union([executionId, z.number().int().nonnegative().transform(String)]).optional(),
  status: z.string().max(100).optional(),
  agent_id: z.string().max(200).nullish(),
  conversation_duration: duration,
  extracted_data: z.preprocess(
    flattenExtractions,
    z.object({ pool_interest: poolInterest, loan_interest: loanInterest, call_outcome: callOutcome }).nullish(),
  ),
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
  // Bolna sends the x-api-secret header on the post-call webhook (VOICE_AGENT.md §3).
  // A ?token= in the URL is not accepted: URLs end up in logs.
  const secret = bolnaSecretFromRequest(req)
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
    .select("id, crop_id, quantity_qtl, options, farmer_id, loan_interest, farmers (phone)")
    .eq("call_id", callId)
    .maybeSingle()
  if (findError) {
    return NextResponse.json({ error: "db_query_failed" }, { status: 500 })
  }

  if (!existing) {
    // Unknown execution id: keep the extraction (ids only, no transcript or phone) so the
    // data is not lost. Never fails the webhook: Bolna retries are harmless.
    console.warn(
      `call-complete: unknown execution id (to ${maskPhone(telephony_data?.to_number)})`
    )
    try {
      // Newer than lib/supabase/types.ts (migration 0021), so typed here.
      const unmatched = (supabase as unknown as {
        from(t: string): { insert(row: object): PromiseLike<{ error: unknown }> }
      }).from("bolna_unmatched_webhooks")
      const { error: storeError } = await unmatched.insert({
        execution_id: callId,
        agent_id: body.agent_id ?? null,
        extracted_data: extracted_data ?? null,
      })
      if (storeError) console.error("call-complete: storing unmatched webhook failed")
    } catch {
      console.error("call-complete: storing unmatched webhook failed")
    }
    return NextResponse.json({ ok: true })
  }

  const updates: {
    pool_interest?: boolean | null
    loan_interest?: string
    call_duration_s?: number
  } = {}
  if (extracted_data?.pool_interest !== undefined) {
    const pi = extracted_data.pool_interest
    updates.pool_interest = pi === "yes" ? true : pi === "no" ? false : null
  }
  const loanAnswer = extracted_data?.loan_interest
  // A "yes" is written separately below with a condition, so concurrent webhooks cannot both send the SMS.
  if (loanAnswer !== undefined && loanAnswer !== "yes") updates.loan_interest = loanAnswer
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

  // Loan SMS: a yes to the warehouse-loan question, once per request. The update only
  // matches a row whose loan_interest is not already "yes", so of two concurrent
  // webhooks exactly one changes the row and sends. SMS failure never fails the webhook.
  if (loanAnswer === "yes") {
    const { data: changed, error } = await supabase
      .from("sale_requests")
      .update({ loan_interest: "yes" })
      .eq("id", existing.id)
      .or("loan_interest.is.null,loan_interest.neq.yes")
      .select("id")
    if (error) {
      return NextResponse.json({ error: "db_update_failed" }, { status: 500 })
    }
    if (changed && changed.length > 0) {
      try {
        await sendLoanSms(supabase, existing)
      } catch {
        console.error("call-complete: loan sms failed")
      }
    }
  }

  return NextResponse.json({ ok: true })
}

interface LoanRequestRow {
  crop_id: string
  quantity_qtl: number | string
  options: unknown
  farmer_id: string
  farmers?: { phone?: string } | { phone?: string }[] | null
}

/** storage_note saved with the request by /api/advise (snake_case, API.md). */
async function sendLoanSms(supabase: ReturnType<typeof createServiceClient>, row: LoanRequestRow) {
  const note = (row.options as { storage_note?: Record<string, unknown> | null } | null)?.storage_note
  const farmer = Array.isArray(row.farmers) ? row.farmers[0] : row.farmers
  if (!note || !farmer?.phone) return
  const template = loanSmsTemplate({
    to: farmer.phone,
    crop: row.crop_id,
    quantityQtls: Number(row.quantity_qtl),
    warehouse: String(note.warehouse),
    loanRs: Number(note.loan_rupees),
    interestRs: Number(note.interest_rupees),
    storageChargeRs: Number(note.storage_charge_rupees),
    // Rows saved before this flag existed count as unconfirmed.
    storageChargeConfirmed: note.storage_charge_confirmed === true,
    loanEligibleAlone: Boolean(note.loan_eligible_alone),
    poolQtyForLoan: Number(note.pool_qty_for_loan),
  })
  await sendSms({ to: farmer.phone, body: template.body, kind: "loan", farmerId: row.farmer_id, supabase })
}
