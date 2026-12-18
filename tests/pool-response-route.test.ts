import { beforeEach, describe, expect, it, vi } from "vitest"

const recordMemberResponse = vi.fn()
const sendSms = vi.fn()
vi.mock("@/lib/supabase/server", () => ({ createServiceClient: () => ({}) }))
vi.mock("@/lib/pooling/respond", () => ({ recordMemberResponse: (...a: unknown[]) => recordMemberResponse(...a) }))
vi.mock("@/lib/sms/client", () => ({ sendSms: (...a: unknown[]) => sendSms(...a) }))

const { POST } = await import("@/app/api/bolna/pool-response/route")

const MEMBER_ID = "11111111-1111-4111-8111-111111111111"
const member = {
  id: MEMBER_ID, poolId: "p", saleRequestId: "s", farmerId: "f", phone: "+919999999999",
  cropId: "ragi", cropNameKn: null, pickupDate: "2026-12-20", pickupPlace: "Kolar",
  vehicleNote: null, warehouseName: null,
}
const call = (answer: string, secret: string | null = "tool-secret") =>
  POST(new Request("http://x/api/bolna/pool-response", {
    method: "POST",
    headers: secret ? { "x-api-secret": secret } : {},
    body: JSON.stringify({ pool_member_id: MEMBER_ID, answer }),
  }))

beforeEach(() => {
  vi.stubEnv("BOLNA_TOOL_SECRET", "tool-secret")
  recordMemberResponse.mockReset()
  sendSms.mockReset().mockResolvedValue({ queued: true })
})

describe("POST /api/bolna/pool-response", () => {
  it("401 without or with a wrong secret", async () => {
    expect((await call("yes", null)).status).toBe(401)
    expect((await call("yes", "nope")).status).toBe(401)
    expect(recordMemberResponse).not.toHaveBeenCalled()
  })
  it("yes (changed) fires the confirmation SMS", async () => {
    recordMemberResponse.mockResolvedValue({ kind: "changed", member, poolStatus: "confirmed" })
    const res = await call("yes")
    expect(res.status).toBe(200)
    expect(sendSms).toHaveBeenCalledOnce()
    expect(sendSms.mock.calls[0][0]).toMatchObject({ kind: "pool_confirm", to: "+919999999999" })
  })
  it("yes on an unchanged retry sends no SMS", async () => {
    recordMemberResponse.mockResolvedValue({ kind: "unchanged" })
    expect((await call("yes")).status).toBe(200)
    expect(sendSms).not.toHaveBeenCalled()
  })
  it("no sends no SMS", async () => {
    recordMemberResponse.mockResolvedValue({ kind: "changed", member, poolStatus: null })
    expect((await call("no")).status).toBe(200)
    expect(sendSms).not.toHaveBeenCalled()
  })
  it("unknown member is 404", async () => {
    recordMemberResponse.mockResolvedValue({ kind: "not_found" })
    expect((await call("yes")).status).toBe(404)
  })
  it("invalid answer is 400", async () => {
    expect((await call("maybe")).status).toBe(400)
  })
})
