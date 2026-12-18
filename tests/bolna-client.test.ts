import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { bolnaOutboundCall } from "../lib/bolna/client"

const input = { agentId: "a", recipientPhoneNumber: "+919999999999", userData: {} }

beforeEach(() => vi.stubEnv("BOLNA_API_KEY", "key"))
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe("bolnaOutboundCall", () => {
  it("fails without an API key", async () => {
    vi.stubEnv("BOLNA_API_KEY", "")
    expect((await bolnaOutboundCall(input)).success).toBe(false)
  })
  it("fails on a non-2xx response", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("no", { status: 500 })))
    const r = await bolnaOutboundCall(input)
    expect(r).toEqual({ success: false, error: "Bolna API 500" })
  })
  it("fails when fetch throws", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("boom") }))
    expect((await bolnaOutboundCall(input)).success).toBe(false)
  })
  it.each([
    [{ execution_id: "e1" }, "e1"],
    [{ call_id: "c1" }, "c1"],
    [{ id: "i1" }, "i1"],
  ])("extracts the id from %j", async (body, id) => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json(body)))
    expect(await bolnaOutboundCall(input)).toEqual({ success: true, callId: id })
  })
  it("succeeds without an id when none is returned", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({})))
    expect(await bolnaOutboundCall(input)).toEqual({ success: true, callId: undefined })
  })
})
