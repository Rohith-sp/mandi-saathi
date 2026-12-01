import { NextResponse, type NextRequest } from "next/server"
import { createServerClient } from "@/lib/supabase/server"

/**
 * Sign out. POST only, so a link or prefetch cannot log the operator out.
 * 303 turns the form POST into a GET of /login.
 */
export async function POST(request: NextRequest) {
  const supabase = await createServerClient()
  await supabase.auth.signOut()
  return NextResponse.redirect(new URL("/login", request.url), 303)
}
