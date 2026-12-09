import { beforeEach, describe, expect, it, vi } from "vitest"
import { POST } from "../app/api/bolna/call-complete/route"

const mocks = vi.hoisted(() => ({
  createServiceClient: vi.fn(),
  findMemberByCallId: vi.fn(),
  recordMemberResponse: vi.fn(),
}))

vi.mock("../lib/supabase/server", () => ({ createServiceClient: mocks.createServiceClient }))
vi.mock("../lib/pooling/db", () => ({ findMemberByCallId: mocks.findMemberByCallId }))
vi.mock("../lib/pooling/respond", () => ({ recordMemberResponse: mocks.recordMemberResponse }))

function webhook(body: object) {
  return new Request("http://localhost/api/bolna/call-complete?token=test-secret", {
    method: "POST",
    body: JSON.stringify(body),
  })
}

describe("Bolna execution webhook", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.stubEnv("BOLNA_TOOL_SECRET", "test-secret")
  })

  it("acknowledges intermediate events without touching a pool or request", async () => {
    expect((await POST(webhook({ id: 12345, status: "call-disconnected" }))).status).toBe(200)
    expect(mocks.createServiceClient).not.toHaveBeenCalled()
  })

  it("correlates a native completed event and stores its extraction and duration", async () => {
    const find = vi.fn().mockReturnValue({ maybeSingle: async () => ({ data: { id: "request-1" } }) })
    const update = vi.fn().mockReturnValue({ eq: async () => ({ error: null }) })
    const database = { from: () => ({ select: () => ({ eq: find }), update }) }
    mocks.createServiceClient.mockReturnValue(database)
    mocks.findMemberByCallId.mockResolvedValue({ data: null, error: null })

    const response = await POST(webhook({
      id: 12345,
      status: "completed",
      extracted_data: { pool_interest: "yes" },
      conversation_duration: 42,
    }))

    expect(response.status).toBe(200)
    expect(find).toHaveBeenCalledWith("call_id", "12345")
    expect(update).toHaveBeenCalledWith({ pool_interest: true, call_duration_s: 42 })
  })
})
