import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  service: vi.fn(),
  operator: { current: null as null | { fpo_id: string; read_only: boolean } },
  user: { current: { id: "u1" } as null | { id: string } },
  sendSms: vi.fn(),
  outbound: vi.fn(),
}))

vi.mock("../lib/supabase/server", () => ({
  createServiceClient: () => mocks.service(),
  createServerClient: async () => ({
    auth: { getUser: async () => ({ data: { user: mocks.user.current }, error: null }) },
    from: () => ({ select: () => ({ eq: () => ({ single: async () => ({ data: mocks.operator.current }) }) }) }),
  }),
}))
vi.mock("../lib/sms/client", () => ({ sendSms: mocks.sendSms }))
vi.mock("../lib/bolna/client", () => ({ bolnaOutboundCall: mocks.outbound }))

import { POST as webhook } from "../app/api/bolna/loan-details/route"
import { PATCH } from "../app/api/loans/[id]/route"
import { POST as collect } from "../app/api/loans/[id]/collect/route"
import { loanDetailsSmsTemplate } from "../lib/sms/templates"
import { parseLoanDetails } from "../lib/loans/shared"
import { validateTemplate } from "../lib/sms/templates"

const ID = "11111111-1111-4111-8111-111111111111"

/** Chainable fake: records filters and the update payload; resolves to `result`. */
function fake(result: { data?: unknown; error?: unknown }) {
  const calls = { filters: [] as [string, unknown][], update: undefined as unknown }
  const q: Record<string, unknown> = {}
  q.select = () => q
  q.eq = (c: string, v: unknown) => (calls.filters.push([c, v]), q)
  q.update = (v: unknown) => ((calls.update = v), q)
  q.maybeSingle = async () => ({ data: result.data ?? null, error: result.error ?? null })
  q.then = (res: (v: unknown) => unknown) => res({ data: result.data ?? null, error: result.error ?? null })
  return { db: { from: () => q }, calls }
}

const hook = (body: object, secret: string | null = "s") =>
  new Request("http://x/api/bolna/loan-details", {
    method: "POST",
    headers: secret ? { "x-api-secret": secret } : {},
    body: JSON.stringify(body),
  })
const lead = {
  id: ID,
  status: "interested",
  estimated_loan_rs: 40000,
  warehouse_name: "KSWC Bangarpet",
  sale_requests: { farmer_id: "f1", farmers: { phone: "+919800000001" } },
}
const extracted = {
  all_result: {
    has_kcc: { objective: "Yes." },
    bank_name: { subjective: "SBI" },
    land_tenure: { objective: "lease" },
    store_months: { objective: "3" },
    overdue_loan: { objective: "no" },
  },
}

describe("loan-details webhook", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.stubEnv("BOLNA_TOOL_SECRET", "s")
    mocks.sendSms.mockResolvedValue({ queued: true })
  })

  it("401 without the secret", async () => {
    expect((await webhook(hook({ id: "e1" }, null))).status).toBe(401)
    expect((await webhook(hook({ id: "e1" }, "bad"))).status).toBe(401)
  })

  it("saves details, sets status, sends the SMS", async () => {
    const f = fake({ data: lead })
    mocks.service.mockReturnValue(f.db)
    const res = await webhook(hook({ execution_id: "e1", status: "completed", extracted_data: extracted }))
    expect(res.status).toBe(200)
    expect(f.calls.update).toMatchObject({
      has_kcc: true, bank_name: "SBI", land_tenure: "lease", store_months: 3, overdue_loan: false,
      status: "details_collected",
    })
    expect(mocks.sendSms).toHaveBeenCalledTimes(1)
    const sms = mocks.sendSms.mock.calls[0][0]
    expect(sms.body).toContain("40,000")
    expect(sms.body).toContain("KSWC Bangarpet")
  })

  it("unknown execution id returns 200 without SMS", async () => {
    mocks.service.mockReturnValue(fake({ data: null }).db)
    const res = await webhook(hook({ id: "nope", status: "completed", extracted_data: extracted }))
    expect(res.status).toBe(200)
    expect(mocks.sendSms).not.toHaveBeenCalled()
  })

  it("SMS failure still returns 200", async () => {
    mocks.service.mockReturnValue(fake({ data: lead }).db)
    mocks.sendSms.mockRejectedValue(new Error("gateway down"))
    const res = await webhook(hook({ id: "e1", status: "completed", extracted_data: extracted }))
    expect(res.status).toBe(200)
  })

  it("a retry on an already collected lead does not text again", async () => {
    mocks.service.mockReturnValue(fake({ data: { ...lead, status: "sent_to_bank" } }).db)
    const f = await webhook(hook({ id: "e1", status: "completed", extracted_data: extracted }))
    expect(f.status).toBe(200)
    expect(mocks.sendSms).not.toHaveBeenCalled()
  })

  it("an unanswered call changes nothing", async () => {
    const f = fake({ data: lead })
    mocks.service.mockReturnValue(f.db)
    const res = await webhook(hook({ id: "e1", status: "no-answer" }))
    expect(res.status).toBe(200)
    expect(f.calls.update).toBeUndefined()
    expect(mocks.sendSms).not.toHaveBeenCalled()
  })
})

describe("parseLoanDetails and SMS", () => {
  it("drops unrecognised answers", () => {
    expect(parseLoanDetails({ has_kcc: "maybe", land_tenure: "Rented", store_months: "9", overdue_loan: "NO", bank_name: " " })).toEqual({
      has_kcc: null, bank_name: null, land_tenure: null, store_months: 9, overdue_loan: false,
    })
  })
  it("SMS fits 4 parts and omits unknown amounts", () => {
    const full = loanDetailsSmsTemplate({ to: "+91", estimatedLoanRs: 40000, warehouse: "KSWC Bangarpet", hasKcc: true })
    expect(validateTemplate({ ...full, kind: "loan" }).ok).toBe(true)
    const bare = loanDetailsSmsTemplate({ to: "+91", estimatedLoanRs: null, warehouse: null, hasKcc: null })
    expect(bare.body).not.toContain("₹")
    expect(bare.body).not.toContain("ಗೋದಾಮು:")
  })
})

describe("PATCH /api/loans/[id]", () => {
  const patch = (body: object) =>
    PATCH(new Request("http://x", { method: "PATCH", body: JSON.stringify(body) }), { params: Promise.resolve({ id: ID }) })
  beforeEach(() => {
    vi.resetAllMocks()
    mocks.user.current = { id: "u1" }
    mocks.operator.current = { fpo_id: "fpo-1", read_only: false }
  })

  it("scopes the update to the operator's FPO", async () => {
    const f = fake({ data: [{ id: ID }] })
    mocks.service.mockReturnValue(f.db)
    expect((await patch({ status: "sent_to_bank", has_kcc: true })).status).toBe(200)
    expect(f.calls.filters).toContainEqual(["fpo_id", "fpo-1"])
    expect(f.calls.filters).toContainEqual(["id", ID])
  })
  it("404 for another FPO's lead", async () => {
    mocks.service.mockReturnValue(fake({ data: [] }).db)
    expect((await patch({ status: "approved" })).status).toBe(404)
  })
  it("refuses the read-only demo login", async () => {
    mocks.operator.current = { fpo_id: "fpo-1", read_only: true }
    const f = fake({ data: [{ id: ID }] })
    mocks.service.mockReturnValue(f.db)
    expect((await patch({ status: "approved" })).status).toBe(403)
    expect(f.calls.update).toBeUndefined()
  })
  it("rejects bad status, unknown keys, empty body", async () => {
    expect((await patch({ status: "done" })).status).toBe(400)
    expect((await patch({ land_tenure: "rented" })).status).toBe(400)
    expect((await patch({ fpo_id: "x" })).status).toBe(400)
    expect((await patch({})).status).toBe(400)
  })
  it("401 when signed out", async () => {
    mocks.user.current = null
    expect((await patch({ status: "approved" })).status).toBe(401)
  })
})

describe("POST /api/loans/[id]/collect", () => {
  const call = () => collect(new Request("http://x", { method: "POST" }), { params: Promise.resolve({ id: ID }) })
  const row = { id: ID, sale_requests: { crop_id: "ragi", quantity_qtl: "20", crops: { name_kn: "ರಾಗಿ" }, farmers: { phone: "+919800000001" } } }
  beforeEach(() => {
    vi.resetAllMocks()
    vi.unstubAllEnvs()
    mocks.user.current = { id: "u1" }
    mocks.operator.current = { fpo_id: "fpo-1", read_only: false }
  })

  it("503 when BOLNA_LOAN_AGENT_ID is missing", async () => {
    vi.stubEnv("BOLNA_LOAN_AGENT_ID", "")
    mocks.service.mockReturnValue(fake({ data: row }).db)
    const res = await call()
    expect(res.status).toBe(503)
    expect(await res.json()).toEqual({ error: "loan_agent_not_configured" })
    expect(mocks.outbound).not.toHaveBeenCalled()
  })
  it("places the call and stores the execution id", async () => {
    vi.stubEnv("BOLNA_LOAN_AGENT_ID", "agent-1")
    const f = fake({ data: row })
    mocks.service.mockReturnValue(f.db)
    mocks.outbound.mockResolvedValue({ success: true, callId: "exec-9" })
    expect((await call()).status).toBe(200)
    expect(mocks.outbound.mock.calls[0][0]).toMatchObject({ agentId: "agent-1", userData: { loan_lead_id: ID, crop_id: "ragi", quantity_qtl: 20 } })
    expect(f.calls.update).toMatchObject({ details_call_id: "exec-9" })
  })
  it("refuses the read-only demo login", async () => {
    vi.stubEnv("BOLNA_LOAN_AGENT_ID", "agent-1")
    mocks.operator.current = { fpo_id: "fpo-1", read_only: true }
    expect((await call()).status).toBe(403)
    expect(mocks.outbound).not.toHaveBeenCalled()
  })
})
