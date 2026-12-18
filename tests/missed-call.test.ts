import { readFileSync } from "node:fs"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { GET, POST } from "../app/api/missed-call/route"
import { callBackMissedCaller, callerFromRequest } from "../lib/missed-call"

const mocks = vi.hoisted(() => ({
  createServiceClient: vi.fn(),
  bolnaOutboundCall: vi.fn(),
  after: vi.fn(),
}))

vi.mock("../lib/supabase/server", () => ({ createServiceClient: mocks.createServiceClient }))
vi.mock("../lib/bolna/client", () => ({ bolnaOutboundCall: mocks.bolnaOutboundCall }))
vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  after: mocks.after,
}))

function database(claimId: string | null, rpcError: object | null = null) {
  const eq = vi.fn().mockResolvedValue({ error: null })
  const update = vi.fn().mockReturnValue({ eq })
  const rpc = vi.fn().mockResolvedValue({ data: claimId, error: rpcError })
  mocks.createServiceClient.mockReturnValue({ rpc, from: () => ({ update }) })
  return { rpc, update, eq }
}

function hook(init: { query?: string; body?: object; form?: string } = {}) {
  const url = `http://localhost/api/missed-call${init.query ?? "?token=hook-secret"}`
  if (init.form) {
    return new Request(url, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: init.form,
    })
  }
  return new Request(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(init.body ?? {}),
  })
}

describe("missed-call webhook", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.stubEnv("MISSED_CALL_SECRET", "hook-secret")
    vi.stubEnv("BOLNA_ADVICE_AGENT_ID", "agent-1")
  })

  it("rejects a request without the secret", async () => {
    const res = await POST(hook({ query: "", body: { phone: "9876543210" } }))
    expect(res.status).toBe(401)
    expect(mocks.after).not.toHaveBeenCalled()
  })

  it("rejects a body with no valid Indian mobile", async () => {
    const res = await POST(hook({ body: { phone: "12345" } }))
    expect(res.status).toBe(400)
    expect(mocks.after).not.toHaveBeenCalled()
  })

  it("answers 200 at once and defers the callback", async () => {
    const res = await POST(hook({ body: { phone: "98765 43210" } }))
    expect(res.status).toBe(200)
    expect(mocks.after).toHaveBeenCalledOnce()
    expect(mocks.bolnaOutboundCall).not.toHaveBeenCalled()
  })

  it("reads the caller from a form body (Exotel CallFrom) and from a GET query", async () => {
    expect(await callerFromRequest(hook({ form: "CallFrom=09876543210&CallTo=08000000000" }))).toBe("+919876543210")
    const get = new Request("http://localhost/api/missed-call?token=hook-secret&From=%2B919876543210")
    expect(await callerFromRequest(get)).toBe("+919876543210")
    expect((await GET(get)).status).toBe(200)
  })
})

describe("callBackMissedCaller", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.stubEnv("BOLNA_ADVICE_AGENT_ID", "agent-1")
  })

  it("claims, calls Bolna with the advice agent, and records the execution id", async () => {
    const db = database("claim-1")
    mocks.bolnaOutboundCall.mockResolvedValue({ success: true, callId: "exec-9" })
    expect(await callBackMissedCaller("+919876543210")).toBe("placed")
    expect(mocks.bolnaOutboundCall).toHaveBeenCalledWith({
      agentId: "agent-1",
      recipientPhoneNumber: "+919876543210",
      userData: { caller_phone: "+919876543210" },
    })
    expect(db.update).toHaveBeenCalledWith({ status: "placed", call_id: "exec-9" })
    expect(db.eq).toHaveBeenCalledWith("id", "claim-1")
  })

  it("ignores a caller inside the cooldown or over a cap without calling Bolna", async () => {
    database(null)
    expect(await callBackMissedCaller("+919876543210")).toBe("ignored")
    expect(mocks.bolnaOutboundCall).not.toHaveBeenCalled()
  })

  it("marks the claim failed when Bolna refuses", async () => {
    const db = database("claim-2")
    mocks.bolnaOutboundCall.mockResolvedValue({ success: false, error: "Bolna API 402" })
    expect(await callBackMissedCaller("+919876543210")).toBe("failed")
    expect(db.update).toHaveBeenCalledWith({ status: "failed", call_id: null })
    // Released claim: migration 0021 makes claim_missed_call ignore status 'failed'.
    expect(readFileSync("supabase/migrations/0021_missed_call_ignore_failed.sql", "utf8")).toMatch(
      /status <> 'failed'/,
    )
  })

  it("fails safely when the claim query errors or the agent id is missing", async () => {
    database(null, { message: "boom" })
    expect(await callBackMissedCaller("+919876543210")).toBe("failed")
    vi.stubEnv("BOLNA_ADVICE_AGENT_ID", "")
    expect(await callBackMissedCaller("+919876543210")).toBe("failed")
    expect(mocks.bolnaOutboundCall).not.toHaveBeenCalled()
  })
})
