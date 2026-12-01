import { createHash, randomUUID } from "node:crypto"

/**
 * Fixed namespace for Mandi Saathi request ids (UUID v5). Never change it:
 * existing rows were keyed with it.
 */
export const REQUEST_ID_NAMESPACE = "6f1c2a52-6e0b-4d6c-9a57-2f0b8d3c1e44"

/** RFC 4122 UUID v5 (SHA-1, name-based). */
export function uuidV5(name: string, namespace: string): string {
  const ns = Buffer.from(namespace.replace(/-/g, ""), "hex")
  const hash = createHash("sha1").update(ns).update(name, "utf8").digest()
  const bytes = hash.subarray(0, 16)
  bytes[6] = (bytes[6] & 0x0f) | 0x50 // version 5
  bytes[8] = (bytes[8] & 0x3f) | 0x80 // RFC 4122 variant
  const hex = bytes.toString("hex")
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

/**
 * Request id for /api/advise. Deterministic per Bolna call_id so retries
 * upsert onto the same primary key; random when there is no call_id.
 */
export function adviseRequestId(callId: string | null): string {
  return callId ? uuidV5(callId, REQUEST_ID_NAMESPACE) : randomUUID()
}
