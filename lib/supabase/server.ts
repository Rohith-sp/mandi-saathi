import "server-only"

import { cache } from "react"
import { type User } from "@supabase/supabase-js"
import type { Database } from "./types"
import type { Db } from "./service"
import { createServerClient as createSsrServerClient } from "@supabase/ssr"
import { cookies } from "next/headers"
export { createServiceClient, type Db } from "./service"

/**
 * Supabase clients.
 *
 * - createServerClient(): anon key + user session via @supabase/ssr cookies.
 *   Use for dashboard data and operator-authenticated paths. RLS applies.
 * - createServiceClient(): SERVICE_ROLE_KEY, bypasses RLS. Server-only.
 *   Use ONLY for admin paths (e.g. /api/advise writes, ingestion). Never
 *   for dashboard data reads that should respect per-FPO RLS.
 */

export async function createServerClient(): Promise<Db> {
  const cookieStore = await cookies()

  return createSsrServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll(cookiesToSet: { name: string; value: string; options?: object }[]) {
          try {
            for (const { name, value, options } of cookiesToSet) {
              cookieStore.set(name, value, options as Record<string, unknown>)
            }
          } catch {
            // In Server Components you can't set cookies; this is a no-op.
          }
        },
      },
    }
  )
}

/**
 * Per-request memoized server client and user (React `cache`, server
 * components only). The dashboard layout and data functions share these so
 * a page render calls `auth.getUser()` once instead of once per component.
 */
export const getRequestClient = cache(createServerClient)

export const getAuthUser = cache(async (): Promise<User | null> => {
  const supabase = await getRequestClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  return user
})
