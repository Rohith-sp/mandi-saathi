import "server-only"

/**
 * Defense in depth for cookie-authenticated writes. Non-browser clients may
 * omit both headers, but still require normal session/FPO authorization.
 * Never use this in place of authentication or on secret-authenticated hooks.
 */
export function isSameOriginMutation(request: Request): boolean {
  if (request.headers.get("sec-fetch-site") === "cross-site") return false
  const origin = request.headers.get("origin")
  if (!origin) return true
  try {
    const parsed = new URL(origin)
    return parsed.origin === origin && parsed.origin === new URL(request.url).origin
  } catch {
    return false
  }
}
