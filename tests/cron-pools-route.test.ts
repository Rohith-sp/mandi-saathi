import { beforeEach, describe, expect, it, vi } from "vitest"

const rpcPoolingCandidates = vi.fn()
const groupPools = vi.fn()
const persistPools = vi.fn()
vi.mock("@/lib/supabase/server", () => ({ createServiceClient: () => ({}) }))
vi.mock("@/lib/pooling/db", () => ({
  rpcPoolingCandidates: (...a: unknown[]) => rpcPoolingCandidates(...a),
  rpcPoolingMandiPrices: async () => ({ data: [], error: null }),
  rpcPoolingWarehouses: async () => ({ data: [], error: null }),
}))
vi.mock("@/lib/pooling/group", () => ({ groupPools: (...a: unknown[]) => groupPools(...a) }))
vi.mock("@/lib/pooling/persist", () => ({ persistPools: (...a: unknown[]) => persistPools(...a) }))

const { POST } = await import("@/app/api/cron/pools/route")
const call = (secret?: string) =>
  POST(new Request("http://x/api/cron/pools", {
    method: "POST",
    headers: secret ? { authorization: `Bearer ${secret}` } : {},
  }))

beforeEach(() => {
  vi.stubEnv("CRON_SECRET", "cron")
  rpcPoolingCandidates.mockReset()
  groupPools.mockReset()
  persistPools.mockReset()
})

describe("POST /api/cron/pools", () => {
  it("401 without or with a wrong secret", async () => {
    expect((await call()).status).toBe(401)
    expect((await call("bad")).status).toBe(401)
    expect(rpcPoolingCandidates).not.toHaveBeenCalled()
  })
  it("returns zeros when no candidates", async () => {
    rpcPoolingCandidates.mockResolvedValue({ data: [], error: null })
    const res = await call("cron")
    expect(await res.json()).toEqual({ created: 0, skipped: 0, unassigned: 0 })
  })
  it("groups and persists candidates", async () => {
    rpcPoolingCandidates.mockResolvedValue({ data: [{ cropId: "ragi" }], error: null })
    groupPools.mockReturnValue({ pools: [{}], unassigned: [{}, {}] })
    persistPools.mockResolvedValue({ created: 1, skipped: 0, failed: 0 })
    const res = await call("cron")
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ created: 1, skipped: 0, unassigned: 2 })
  })
  it("500 when a pool write fails", async () => {
    rpcPoolingCandidates.mockResolvedValue({ data: [{ cropId: "ragi" }], error: null })
    groupPools.mockReturnValue({ pools: [{}], unassigned: [] })
    persistPools.mockResolvedValue({ created: 0, skipped: 0, failed: 1 })
    expect((await call("cron")).status).toBe(500)
  })
})
