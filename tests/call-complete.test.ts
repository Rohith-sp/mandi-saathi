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
  return new Request("http://localhost/api/bolna/call-complete", {
    method: "POST",
    headers: { "x-api-secret": "test-secret" },
    body: JSON.stringify(body),
  })
}

describe("Bolna execution webhook", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.stubEnv("BOLNA_TOOL_SECRET", "test-secret")
  })

  it("rejects the secret in the query string (header only)", async () => {
    const req = new Request("http://localhost/api/bolna/call-complete?token=test-secret", {
      method: "POST",
      body: JSON.stringify({ id: 1, status: "completed" }),
    })
    expect((await POST(req)).status).toBe(401)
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

  it.each([
    ["Yes.", { pool_interest: true, call_duration_s: 30 }],
    ["NO", { pool_interest: false, call_duration_s: 30 }],
    ["Not asked", { pool_interest: null, call_duration_s: 30 }],
    ["maybe later", { call_duration_s: 30 }],
    [{ value: "yes" }, { call_duration_s: 30 }],
    [{ objective: "no", confidence: 0.9 }, { pool_interest: false, call_duration_s: 30 }],
  ])("normalises free-text extraction %j without rejecting the webhook", async (raw, expected) => {
    const find = vi.fn().mockReturnValue({ maybeSingle: async () => ({ data: { id: "request-1" } }) })
    const update = vi.fn().mockReturnValue({ eq: async () => ({ error: null }) })
    mocks.createServiceClient.mockReturnValue({ from: () => ({ select: () => ({ eq: find }), update }) })
    mocks.findMemberByCallId.mockResolvedValue({ data: null, error: null })

    const response = await POST(webhook({
      id: "exec-1",
      status: "completed",
      extracted_data: { pool_interest: raw, call_outcome: "Options_Given", call_summary: "..." },
      conversation_duration: 30,
    }))

    expect(response.status).toBe(200)
    expect(update).toHaveBeenCalledWith(expected)
  })

  it("reads Bolna's category-nested extraction payload", async () => {
    const find = vi.fn().mockReturnValue({ maybeSingle: async () => ({ data: { id: "request-1" } }) })
    const update = vi.fn().mockReturnValue({ eq: async () => ({ error: null }) })
    mocks.createServiceClient.mockReturnValue({ from: () => ({ select: () => ({ eq: find }), update }) })
    mocks.findMemberByCallId.mockResolvedValue({ data: null, error: null })

    const response = await POST(webhook({
      id: "exec-2",
      status: "completed",
      extracted_data: {
        all_result: {
          pool_interest: { subjective: null, objective: "yes", confidence: 0.95, status: "completed" },
          call_outcome: { subjective: null, objective: "options_given", confidence: 0.95 },
        },
      },
      conversation_duration: 95,
    }))

    expect(response.status).toBe(200)
    expect(update).toHaveBeenCalledWith({ pool_interest: true, call_duration_s: 95 })
  })
})
