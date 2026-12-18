import "server-only"

import { NextResponse } from "next/server"
import { z } from "zod"
import { createServerClient } from "@/lib/supabase/server"

/**
 * Operator session check shared by the /api/loans routes: signed in, linked to an FPO,
 * not the read-only demo login. Returns the FPO id or a ready error response.
 */
export async function requireWritableOperator(): Promise<{ fpoId: string } | { error: NextResponse }> {
  const supabase = await createServerClient()
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()
  if (authError || !user) return { error: NextResponse.json({ error: "unauthorized" }, { status: 401 }) }
  const { data: operator } = await supabase
    .from("operators")
    .select("fpo_id, read_only")
    .eq("user_id", user.id)
    .single()
  if (!operator) return { error: NextResponse.json({ error: "forbidden" }, { status: 403 }) }
  // Public demo login: editing or calling would touch real farmers.
  if (operator.read_only) return { error: NextResponse.json({ error: "read_only" }, { status: 403 }) }
  return { fpoId: operator.fpo_id as string }
}

export const leadId = z.string().uuid()
