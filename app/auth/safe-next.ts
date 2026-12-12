/** Where a signed-in operator lands when no valid `next` is given. */
export const DEFAULT_AFTER_LOGIN = "/overview"

/**
 * Return `next` only if it is a same-origin path. Rejects absolute URLs,
 * protocol-relative "//host" and "/\host" (browsers treat "\" as "/"),
 * so the auth callback cannot be used as an open redirect.
 */
export function safeNextPath(next: string | null | undefined): string {
  if (!next) return DEFAULT_AFTER_LOGIN
  if (!next.startsWith("/")) return DEFAULT_AFTER_LOGIN
  if (next.startsWith("//") || next.startsWith("/\\")) return DEFAULT_AFTER_LOGIN
  // Control characters (tab/newline) are stripped by URL parsers and can
  // turn "/\t/evil.com" into "//evil.com".
  // eslint-disable-next-line no-control-regex -- matching control chars is the point
  if (/[\u0000-\u001f\u007f]/.test(next)) return DEFAULT_AFTER_LOGIN
  return next
}
