/**
 * Pure pool-confirmation state rules (ARCHITECTURE §3.5). No I/O.
 */

export type MemberResponse = "pending" | "yes" | "no" | "no_answer"
export type FinalPoolStatus = "confirmed" | "cancelled"

/**
 * When no member is pending: confirmed if at least one said yes, else
 * cancelled. While any member is pending: null (no change).
 */
export function nextPoolStatus(responses: readonly MemberResponse[]): FinalPoolStatus | null {
  if (responses.some((r) => r === "pending")) return null
  return responses.includes("yes") ? "confirmed" : "cancelled"
}

/**
 * sale_requests that go back to 'open': every member's request when the pool
 * is cancelled; otherwise only the request of a member who answered no.
 */
export function requestIdsToReopen(inputs: {
  poolStatus: FinalPoolStatus | null
  answeringRequestId: string
  answer: MemberResponse
  memberRequestIds: readonly string[]
}): string[] {
  const { poolStatus, answeringRequestId, answer, memberRequestIds } = inputs
  if (poolStatus === "cancelled") return [...memberRequestIds]
  if (answer === "no") return [answeringRequestId]
  return []
}
