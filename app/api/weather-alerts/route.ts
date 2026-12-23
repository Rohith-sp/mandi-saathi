import { NextResponse } from "next/server"
import { isSameOriginMutation } from "@/lib/http/same-origin"
import { z } from "zod"
import { createServerClient, createServiceClient } from "@/lib/supabase/server"
import { sendSms } from "@/lib/sms/client"
import { previewWarning, sendWarning } from "@/lib/weather/alert"

export const runtime = "nodejs"
// SMS go out 5 at a time with an 8 s gateway timeout each.
export const maxDuration = 60

const bodySchema = z.object({
  district: z.string().trim().min(1).max(100),
  taluk: z.string().trim().min(1).max(100).nullish(),
  /** false (default) = preview only; true = send. */
  confirm: z.boolean().optional(),
})

export async function POST(req: Request) {
  if (!isSameOriginMutation(req)) return NextResponse.json({ error: "invalid_origin" }, { status: 403 })
  let body: z.infer<typeof bodySchema>
  try {
    body = bodySchema.parse(await req.json())
  } catch {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 })
  }

  const supabase = await createServerClient()
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()
  if (authError || !user) return NextResponse.json({ error: "unauthorized" }, { status: 401 })

  const { data: operator } = await supabase
    .from("operators")
    .select("fpo_id, read_only")
    .eq("user_id", user.id)
    .single()
  if (!operator) return NextResponse.json({ error: "forbidden" }, { status: 403 })
  // Read-only operators: sending would text real farmers. Refused for preview too.
  if (operator.read_only) return NextResponse.json({ error: "read_only" }, { status: 403 })

  const district = body.district
  const taluk = body.taluk ?? null
  const today = new Date()

  try {
    if (!body.confirm) {
      // Preview reads through the operator's session, so RLS applies as well as the fpo_id filters.
      const preview = await previewWarning({ db: supabase, fpoId: operator.fpo_id, district, taluk, today })
      return NextResponse.json(preview)
    }

    const service = createServiceClient()
    const result = await sendWarning({
      db: service,
      fpoId: operator.fpo_id,
      userId: user.id,
      district,
      taluk,
      today,
      send: ({ to, body: text, farmerId }) =>
        sendSms({ to, body: text, kind: "weather", farmerId, supabase: service }),
    })
    if (!result.ok) {
      const status = result.error === "already_sent" ? 409 : result.error === "all_failed" ? 502 : 422
      return NextResponse.json({ error: result.error }, { status })
    }
    return NextResponse.json(result)
  } catch (err) {
    console.error(`weather warning failed: ${err instanceof Error ? err.name : "unknown"}`)
    return NextResponse.json({ error: "db_query_failed" }, { status: 500 })
  }
}
