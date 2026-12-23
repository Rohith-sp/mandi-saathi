import { NextResponse } from "next/server"
import { isSameOriginMutation } from "@/lib/http/same-origin"
import { createServiceClient } from "@/lib/supabase/server"
import { loanPatchSchema, loansTable } from "@/lib/loans/shared"
import { leadId, requireWritableOperator } from "@/lib/loans/operator"

export const runtime = "nodejs"

/** Operator edit of one loan lead: status and the five collected details (fallback to the call). */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!isSameOriginMutation(req)) return NextResponse.json({ error: "invalid_origin" }, { status: 403 })
  const { id } = await params
  if (!leadId.safeParse(id).success) return NextResponse.json({ error: "not_found" }, { status: 404 })

  let body: ReturnType<typeof loanPatchSchema.parse>
  try {
    body = loanPatchSchema.parse(await req.json())
  } catch {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 })
  }

  const op = await requireWritableOperator()
  if ("error" in op) return op.error

  // Service client for the write (RLS only grants select); the fpo_id filter scopes it.
  const { data, error } = await loansTable(createServiceClient())
    .update({ ...body, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("fpo_id", op.fpoId)
    .select("id")
  if (error) return NextResponse.json({ error: "db_update_failed" }, { status: 500 })
  if (!data || data.length === 0) return NextResponse.json({ error: "not_found" }, { status: 404 })
  return NextResponse.json({ ok: true })
}
