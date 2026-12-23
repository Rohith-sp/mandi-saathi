import "server-only"

export type SideEffectResult<T> =
  | { ok: true; data: T }
  | { ok: false; kind: "timeout" | "error" }

/**
 * Execute an outbound side effect once with a finite timeout. It deliberately
 * does not retry: an SMS/call can outlive the HTTP timeout and be duplicated.
 */
export async function executeOnce<T>(
  effect: (signal: AbortSignal) => Promise<T>,
  timeoutMs: number,
): Promise<SideEffectResult<T>> {
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 120_000) {
    throw new Error("invalid side-effect timeout")
  }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const data = await effect(controller.signal)
    return { ok: true, data }
  } catch {
    return { ok: false, kind: controller.signal.aborted ? "timeout" : "error" }
  } finally {
    clearTimeout(timer)
  }
}
