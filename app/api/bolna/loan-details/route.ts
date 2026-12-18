import { NextResponse } from "next/server"
import { z } from "zod"
import { bolnaSecretFromRequest, checkBolnaSecret } from "@/lib/auth"
import { createServiceClient } from "@/lib/supabase/server"
import { maskPhone } from "@/lib/data/mask"
import { sendSms } from "@/lib/sms/client"
import { loanDetailsSmsTemplate } from "@/lib/sms/templates"
import { hasAnyDetail, loansTable, parseLoanDetails } from "@/lib/loans/shared"

export const runtime = "nodejs"

const executionId = z.string().trim().min(1).max(200)
const bodySchema = z
  .object({
    execution_id: executionId.optional(),
    id: z.union([executionId, z.number().int().nonnegative().transform(String)]).optional(),
    status: z.string().max(100).optional(),
    extracted_data: z.unknown().optional(),
  })
  .refine((b) => b.execution_id !== undefined || b.id !== undefined)

const terminalStatuses = new Set([
  "completed", "canceled", "failed", "stopped", "error", "balance-low", "busy", "no-answer",
])

type One<T> = T | T[] | null | undefined
const one = <T,>(x: One<T>): T | null => (Array.isArray(x) ? (x[0] ?? null) : (x ?? null))

interface LeadRow {
  id: string
  status: string
  estimated_loan_rs: number | null
  warehouse_name: string | null
  sale_requests: One<{ farmer_id: string; farmers: One<{ phone: string | null }> }>
}

/** Post-call webhook of the loan details agent (docs/bolna-prompts.md, "Loan details agent"). */
export async function POST(req: Request) {
  if (!checkBolnaSecret(bolnaSecretFromRequest(req), process.env.BOLNA_TOOL_SECRET)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 })
  }

  let body: z.infer<typeof bodySchema>
  try {
    body = bodySchema.parse(await req.json())
  } catch {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 })
  }
  if (body.status && !terminalStatuses.has(body.status)) return NextResponse.json({ ok: true })

  const callId = body.execution_id ?? body.id!
  const supabase = createServiceClient()

  const { data, error } = await loansTable(supabase)
    .select("id, status, estimated_loan_rs, warehouse_name, sale_requests (farmer_id, farmers (phone))")
    .eq("details_call_id", callId)
    .maybeSingle()
  if (error) return NextResponse.json({ error: "db_query_failed" }, { status: 500 })
  const lead = data as LeadRow | null
  if (!lead) {
    // Unknown execution id: Bolna retries are harmless.
    console.warn("loan-details: unknown execution id")
    return NextResponse.json({ ok: true })
  }

  const details = parseLoanDetails(body.extracted_data)
  // Unanswered or failed call: nothing to save, the operator can call again.
  if (!hasAnyDetail(details)) return NextResponse.json({ ok: true })

  const firstTime = lead.status === "interested"
  const { error: updateError } = await loansTable(supabase)
    .update({
      ...details,
      ...(firstTime ? { status: "details_collected" } : {}),
      updated_at: new Date().toISOString(),
    })
    .eq("id", lead.id)
  if (updateError) return NextResponse.json({ error: "db_update_failed" }, { status: 500 })

  // SMS once, on the first details. Failure never fails the webhook.
  const request = one(lead.sale_requests)
  const phone = one(request?.farmers)?.phone
  if (firstTime && phone) {
    try {
      const sms = loanDetailsSmsTemplate({
        to: phone,
        estimatedLoanRs: lead.estimated_loan_rs,
        warehouse: lead.warehouse_name,
        hasKcc: details.has_kcc,
      })
      const result = await sendSms({
        to: phone,
        body: sms.body,
        // sms_log.kind is free text; the client's kind union predates 'loan_details'.
        kind: "loan_details" as never,
        farmerId: request?.farmer_id,
        supabase,
      })
      if (!result.queued) console.error(`loan-details: sms not queued to ${maskPhone(phone)}`)
    } catch {
      console.error("loan-details: sms failed")
    }
  }
  return NextResponse.json({ ok: true })
}
