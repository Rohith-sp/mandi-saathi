import { beforeEach, describe, expect, it, vi } from "vitest"
import type { Db } from "../lib/supabase/service"

const refreshSmsStatuses = vi.fn()
vi.mock("@/lib/supabase/server", () => ({ createServiceClient: () => ({}) }))

import { mapGatewayState, refreshSmsStatuses as realRefresh } from "../lib/sms/status"

describe("mapGatewayState", () => {
  it.each([
    ["Pending", "queued"], ["Processed", "queued"], ["Sent", "sent"],
    ["Delivered", "delivered"], ["Failed", "failed"], ["Cancelled", "failed"], [undefined, "queued"],
  ])("%s -> %s", (s, want) => expect(mapGatewayState(s)).toBe(want))
})

function fakeDb(rows: { id: string; provider_id: string; status: string }[]) {
  const updates: { id: string; patch: Record<string, unknown> }[] = []
  const q: Record<string, unknown> = {}
  for (const m of ["select", "in", "not", "gte", "order"]) q[m] = () => q
  q.limit = async () => ({ data: rows, error: null })
  const db = {
    from: () => ({
      ...q,
      update: (patch: Record<string, unknown>) => ({
        eq: async (_c: string, id: string) => {
          updates.push({ id, patch })
          return { error: null }
        },
      }),
    }),
  } as unknown as Db
  return { db, updates }
}

describe("refreshSmsStatuses", () => {
  beforeEach(() => {
    vi.stubEnv("SMS_GATEWAY_USER", "u")
    vi.stubEnv("SMS_GATEWAY_PASSWORD", "p")
  })

  it("updates per state and survives one failing lookup", async () => {
    const { db, updates } = fakeDb([
      { id: "1", provider_id: "g1", status: "queued" },
      { id: "2", provider_id: "g2", status: "queued" },
      { id: "3", provider_id: "g3", status: "queued" },
    ])
    const fetchImpl = vi.fn(async (url: string) => {
      if (url.endsWith("/g1")) return Response.json({ state: "Delivered" })
      if (url.endsWith("/g2")) throw new Error("timeout")
      return Response.json({ state: "Failed", reason: "x" })
    }) as unknown as typeof fetch
    const r = await realRefresh({ supabase: db, fetchImpl })
    expect(r).toEqual({ checked: 3, updated: 2, errors: 1 })
    expect(updates.find((u) => u.id === "1")?.patch).toMatchObject({ status: "delivered" })
    expect(updates.find((u) => u.id === "3")?.patch).toMatchObject({ status: "failed" })
  })

  it("does nothing when the gateway is not configured", async () => {
    vi.stubEnv("SMS_GATEWAY_USER", "")
    const { db } = fakeDb([])
    expect(await realRefresh({ supabase: db })).toEqual({ checked: 0, updated: 0, errors: 0 })
  })
})

describe("POST /api/cron/sms-status", () => {
  it("401 without the cron secret", async () => {
    vi.stubEnv("CRON_SECRET", "cron")
    vi.doMock("@/lib/sms/status", () => ({ refreshSmsStatuses }))
    const { POST } = await import("@/app/api/cron/sms-status/route")
    const res = await POST(new Request("http://x/api/cron/sms-status", { method: "POST" }))
    expect(res.status).toBe(401)
    expect(refreshSmsStatuses).not.toHaveBeenCalled()
  })
  it("200 with the secret", async () => {
    vi.stubEnv("CRON_SECRET", "cron")
    refreshSmsStatuses.mockResolvedValue({ checked: 0, updated: 0, errors: 0 })
    const { POST } = await import("@/app/api/cron/sms-status/route")
    const res = await POST(new Request("http://x/api/cron/sms-status", {
      method: "POST", headers: { authorization: "Bearer cron" },
    }))
    expect(res.status).toBe(200)
  })
})
