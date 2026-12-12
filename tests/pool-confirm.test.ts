import { describe, expect, it, vi, beforeEach } from "vitest"

// Operator row returned for the signed-in user; set per test.
let operatorRow: { fpo_id: string; read_only: boolean } | null = null
const createServiceClient = vi.fn()

function query(result: unknown) {
  const q: Record<string, unknown> = {}
  for (const m of ["select", "eq", "order"]) q[m] = () => q
  q.single = async () => ({ data: result, error: null })
  q.maybeSingle = async () => ({ data: null, error: null }) // pool lookup: not found
  return q
}

vi.mock("@/lib/supabase/server", () => ({
  createServerClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: "user-1" } }, error: null }) },
    from: (table: string) => query(table === "operators" ? operatorRow : null),
  }),
  createServiceClient: () => createServiceClient(),
}))
vi.mock("@/lib/pooling/calls", () => ({ startConfirmationCalls: vi.fn() }))

const { POST } = await import("@/app/api/pools/[id]/confirm/route")

const POOL_ID = "11111111-1111-4111-8111-111111111111"
const confirm = () =>
  POST(
    new Request(`http://localhost/api/pools/${POOL_ID}/confirm`, {
      method: "POST",
      body: JSON.stringify({ pickup_date: "2026-12-20", pickup_place: "Srinivaspur APMC gate" }),
    }),
    { params: Promise.resolve({ id: POOL_ID }) }
  )

describe("POST /api/pools/[id]/confirm", () => {
  beforeEach(() => createServiceClient.mockReset())

  it("rejects a read-only (demo) operator before touching the pool", async () => {
    operatorRow = { fpo_id: "fpo-demo", read_only: true }
    const res = await confirm()
    expect(res.status).toBe(403)
    expect(await res.json()).toEqual({ error: "read_only" })
    expect(createServiceClient).not.toHaveBeenCalled()
  })

  it("lets a normal operator past the read-only check", async () => {
    operatorRow = { fpo_id: "fpo-1", read_only: false }
    const res = await confirm()
    expect(res.status).toBe(404) // stub pool lookup finds nothing
    expect(createServiceClient).not.toHaveBeenCalled()
  })
})
