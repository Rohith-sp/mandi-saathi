import { NextResponse } from "next/server"
import { isSameOriginMutation } from "@/lib/http/same-origin"
import { createServiceClient } from "@/lib/supabase/server"
import { bolnaOutboundCall } from "@/lib/bolna/client"
import { maskPhone } from "@/lib/data/mask"
import { loansTable } from "@/lib/loans/shared"
import { leadId, requireWritableOperator } from "@/lib/loans/operator"

export const runtime = "nodejs"

type One<T> = T | T[] | null | undefined
const one = <T,>(x: One<T>): T | null => (Array.isArray(x) ? (x[0] ?? null) : (x ?? null))

/** Place the loan agent's outbound call to collect the farmer's loan details. */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!isSameOriginMutation(_req)) return NextResponse.json({ error: "invalid_origin" }, { status: 403 })
  const { id } = await params
  if (!leadId.safeParse(id).success) return NextResponse.json({ error: "not_found" }, { status: 404 })

  const op = await requireWritableOperator()
  if ("error" in op) return op.error

  const service = createServiceClient()
  const { data, error } = await loansTable(service)
    .select("id, sale_requests (crop_id, quantity_qtl, crops (name_kn), farmers (phone))")
    .eq("id", id)
    .eq("fpo_id", op.fpoId)
    .maybeSingle()
  if (error) return NextResponse.json({ error: "db_query_failed" }, { status: 500 })
  if (!data) return NextResponse.json({ error: "not_found" }, { status: 404 })

  const agentId = process.env.BOLNA_LOAN_AGENT_ID
  if (!agentId) return NextResponse.json({ error: "loan_agent_not_configured" }, { status: 503 })

  const request = one(
    data.sale_requests as One<{
      crop_id: string
      quantity_qtl: number | string
      crops: One<{ name_kn: string | null }>
      farmers: One<{ phone: string | null }>
    }>,
  )
  const phone = one(request?.farmers)?.phone
  if (!request || !phone) return NextResponse.json({ error: "no_phone" }, { status: 422 })

  const result = await bolnaOutboundCall({
    agentId,
    recipientPhoneNumber: phone,
    userData: {
      loan_lead_id: id,
      crop_id: request.crop_id,
      crop_kn: one(request.crops)?.name_kn ?? null,
      quantity_qtl: Number(request.quantity_qtl),
    },
  })
  if (!result.success) {
    console.error(`loan call failed to ${maskPhone(phone)}`)
    return NextResponse.json({ error: "call_failed" }, { status: 502 })
  }
  if (!result.callId) console.warn(`loan call to ${maskPhone(phone)} returned no execution id`)

  const { error: saveError } = await loansTable(service)
    .update({ details_call_id: result.callId ?? null, updated_at: new Date().toISOString() })
    .eq("id", id)
  if (saveError) return NextResponse.json({ error: "db_update_failed" }, { status: 500 })
  return NextResponse.json({ ok: true })
}
