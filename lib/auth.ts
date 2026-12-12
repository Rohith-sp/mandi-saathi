import "server-only"

import crypto from "node:crypto"

// Hash both sides first so the compare is constant-time and the secret's
// length is not revealed by an early return.
function safeEqual(a: string, b: string): boolean {
  const ha = crypto.createHash("sha256").update(a).digest()
  const hb = crypto.createHash("sha256").update(b).digest()
  return crypto.timingSafeEqual(ha, hb)
}

/**
 * Constant-time compare for the Bolna webhook secret (x-api-secret header).
 * Returns false when either value is missing.
 */
export function checkBolnaSecret(
  header: string | null,
  expected: string | undefined
): boolean {
  if (!header || !expected) return false
  return safeEqual(header, expected)
}

/**
 * Constant-time compare for the cron secret (Authorization: Bearer header).
 * Returns false when either value is missing.
 */
export function checkCronSecret(
  header: string | null,
  expected: string | undefined
): boolean {
  if (!header || !expected) return false
  return safeEqual(header, expected)
}

/**
 * Bolna secret from the x-api-secret header. The `?token=` query param is
 * accepted only where allowQueryToken is set: /api/missed-call, because
 * telephony providers and the gateway-phone app often cannot set headers.
 * Bolna tools and the post-call webhook send the header.
 */
export function bolnaSecretFromRequest(
  req: Request,
  { allowQueryToken = false }: { allowQueryToken?: boolean } = {}
): string | null {
  const header = req.headers.get("x-api-secret")
  if (header) return header
  if (!allowQueryToken) return null
  return new URL(req.url).searchParams.get("token") || null
}

/** Cron secret from `Authorization: Bearer <secret>`. */
export function cronSecretFromRequest(req: Request): string | null {
  const auth = req.headers.get("authorization")
  const m = auth?.match(/^Bearer\s+(.+)$/i)
  return m ? m[1] : null
}
