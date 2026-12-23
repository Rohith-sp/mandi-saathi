import { createServerClient } from "@supabase/ssr"
import { NextResponse, type NextRequest } from "next/server"

/**
 * Refreshes the Supabase session cookie on every request (Next 16 `proxy`).
 *
 * Without this, the access token expires while the operator is using the
 * dashboard and @supabase/ssr has no chance to rotate it. `getUser()` is the
 * call that triggers the refresh; its result is not used here because the
 * dashboard layout already redirects unauthenticated users.
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet, headers) {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value)
          }
          const previous = response
          response = NextResponse.next({ request })
          for (const cookie of previous.cookies.getAll()) {
            response.cookies.set(cookie)
          }
          // SSR supplies cache headers on its first write only. Preserve them
          // across later writes so a shared cache cannot store auth cookies.
          for (const key of ["cache-control", "expires", "pragma"]) {
            const value = previous.headers.get(key)
            if (value) response.headers.set(key, value)
          }
          for (const [key, value] of Object.entries(headers)) {
            response.headers.set(key, value)
          }
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(
              name,
              value,
              options
            )
          }
        },
      },
    }
  )

  await supabase.auth.getUser()

  return response
}

export const config = {
  matcher: [
    // Everything except: machine-to-machine API routes (secret-authed, no
    // session cookie), Next static/image assets, the favicon and image files.
    // /api/pools/* still runs here because the dashboard calls it with the
    // operator's session.
    "/((?!api/(?:advise|bolna|cron|health)(?:/|$)|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
}
