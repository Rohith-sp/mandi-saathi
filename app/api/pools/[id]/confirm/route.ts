import { NextResponse, after } from "next/server"
import { isSameOriginMutation } from "@/lib/http/same-origin"
import { z } from "zod"
import { createServerClient, createServiceClient } from "@/lib/supabase/server"
import { startConfirmationCalls, type ConfirmationMember } from "@/lib/pooling/calls"

const confirmSchema = z.object({
  pickup_date: z.string().date(), // strict ISO YYYY-MM-DD
  pickup_place: z.string().trim().min(1).max(200),
  vehicle_note: z.string().trim().max(200).optional(),
})

export const runtime = "nodejs"
// Outbound calls run in after() at 1 call/second; a pool holds at most
// TRUCK_CAPACITY_QTL of requests, so a handful of members. 60 s leaves room.
export const maxDuration = 60

type One<T> = T | T[] | null
function one<T>(x: One<T>): T | null {
  return Array.isArray(x) ? (x[0] ?? null) : x
}

interface MemberRow {
  id: string
  sale_requests: One<{ quantity_qtl: number | string; farmers: One<{ phone: string | null }> }>
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!isSameOriginMutation(req)) {
    return NextResponse.json({ error: "invalid_origin" }, { status: 403 })
  }
  const { id: poolId } = await params
  if (!z.string().uuid().safeParse(poolId).success) {
    return NextResponse.json({ error: "not_found" }, { status: 404 })
  }

  let body: z.infer<typeof confirmSchema>
  try {
    body = confirmSchema.parse(await req.json())
  } catch {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 })
  }

  const supabase = await createServerClient()

  // Auth: operator session (via Supabase Auth cookie)
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()
  if (authError || !user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 })
  }

  const { data: operator } = await supabase
    .from("operators")
    .select("fpo_id, read_only")
    .eq("user_id", user.id)
    .single()
  if (!operator) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 })
  }
  // Read-only operators: confirming would place real calls.
  if (operator.read_only) {
    return NextResponse.json({ error: "read_only" }, { status: 403 })
  }

  // Ownership: RLS + explicit fpo_id check
  const { data: pool, error: poolError } = await supabase
    .from("pools")
    .select("id, crop_id, status, crops (name_kn)")
    .eq("id", poolId)
    .eq("fpo_id", operator.fpo_id)
    .maybeSingle()
  if (poolError || !pool) {
    return NextResponse.json({ error: "not_found" }, { status: 404 })
  }
  if (pool.status !== "proposed") {
    return NextResponse.json({ error: "pool_not_proposed" }, { status: 409 })
  }

  const agentId = process.env.BOLNA_POOL_AGENT_ID
  if (!agentId) {
    return NextResponse.json({ error: "bolna_not_configured" }, { status: 500 })
  }

  const { pickup_date, pickup_place, vehicle_note } = body
  const service = createServiceClient()

  // Members + phones via service client (ownership verified above).
  const { data: memberRows, error: membersError } = await service
    .from("pool_members")
    .select("id, sale_requests (quantity_qtl, farmers (phone))")
    .eq("pool_id", poolId)
    .order("id")
  if (membersError) {
    return NextResponse.json({ error: "db_query_failed" }, { status: 500 })
  }

  // Conditional transition: only one confirm wins.
  const { data: moved, error: updateError } = await service
    .from("pools")
    .update({
      status: "confirming",
      pickup_date,
      pickup_place,
      vehicle_note: vehicle_note || null,
    })
    .eq("id", poolId)
    .eq("status", "proposed")
    .select("id")
  if (updateError) {
    return NextResponse.json({ error: "db_update_failed" }, { status: 500 })
  }
  if (!moved || moved.length === 0) {
    return NextResponse.json({ error: "pool_not_proposed" }, { status: 409 })
  }

  const members: ConfirmationMember[] = ((memberRows ?? []) as unknown as MemberRow[]).map((m) => {
    const sr = one(m.sale_requests)
    return {
      memberId: m.id,
      phone: (sr ? one(sr.farmers)?.phone : null) ?? null,
      quantityQtl: sr ? Number(sr.quantity_qtl) : null,
    }
  })

  const cropKn = one(pool.crops as One<{ name_kn: string | null }>)?.name_kn ?? null

  // Respond now; place calls after the response is sent.
  after(async () => {
    try {
      await startConfirmationCalls({
        supabase: service,
        agentId,
        poolId,
        cropId: pool.crop_id,
        cropKn,
        pickupDate: pickup_date,
        pickupPlace: pickup_place,
        vehicleNote: vehicle_note || null,
        members,
      })
    } catch (err) {
      console.error(`pool confirmation calls aborted: ${err instanceof Error ? err.name : "unknown"}`)
    }
  })

  // Calls are scheduled, not yet placed; per-member results land on pool_members.
  return NextResponse.json({ calls_started: members.filter((m) => m.phone).length })
}
