import { NextResponse } from "next/server"
import { z } from "zod"
import { bolnaSecretFromRequest, checkBolnaSecret } from "@/lib/auth"
import { createServiceClient } from "@/lib/supabase/server"
import { sendSms } from "@/lib/sms/client"
import { poolConfirmSmsTemplate } from "@/lib/sms/templates"
import { recordMemberResponse } from "@/lib/pooling/respond"

const poolResponseSchema = z.object({
  pool_member_id: z.string().uuid(),
  answer: z.enum(["yes", "no"]),
})

export const runtime = "nodejs"

export async function POST(req: Request) {
  // Tool call: header only (VOICE_AGENT.md §2 tool headers).
  if (!checkBolnaSecret(bolnaSecretFromRequest(req), process.env.BOLNA_TOOL_SECRET)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 })
  }

  let body: z.infer<typeof poolResponseSchema>
  try {
    body = poolResponseSchema.parse(await req.json())
  } catch {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 })
  }

  const supabase = createServiceClient()
  const result = await recordMemberResponse(supabase, body.pool_member_id, body.answer)

  if (result.kind === "error") {
    return NextResponse.json({ error: result.error }, { status: 500 })
  }
  if (result.kind === "not_found") {
    return NextResponse.json({ error: "not_found" }, { status: 404 })
  }

  // SMS only when this request changed the member to yes (retries send nothing).
  if (result.kind === "changed" && body.answer === "yes") {
    const m = result.member
    if (m.phone) {
      await sendSms({
        to: m.phone,
        body: poolConfirmSmsTemplate({
          to: m.phone,
          crop: m.cropNameKn ?? m.cropId,
          pickupDate: m.pickupDate ?? "",
          pickupPlace: m.pickupPlace ?? "",
          vehicleNote: m.vehicleNote ?? undefined,
          warehouseName: m.warehouseName ?? undefined,
        }).body,
        kind: "pool_confirm",
        farmerId: m.farmerId ?? undefined,
        supabase,
      }).catch(() => {}) // SMS failure never fails
    }
  }

  return NextResponse.json({ ok: true })
}
