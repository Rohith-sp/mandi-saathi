import { NextResponse, type NextRequest } from "next/server"
import { isSameOriginMutation } from "@/lib/http/same-origin"
import { createServerClient } from "@/lib/supabase/server"

/**
 * Sign out. POST only, so a link or prefetch cannot log the operator out.
 * 303 turns the form POST into a GET of /login.
 */
export async function POST(request: NextRequest) {
  if (!isSameOriginMutation(request)) return NextResponse.json({ error: "invalid_origin" }, { status: 403 })
  const supabase = await createServerClient()
  await supabase.auth.signOut()
  return NextResponse.redirect(new URL("/login", request.url), 303)
}
