import { beforeEach, describe, expect, it, vi } from "vitest"
import { POST } from "../app/api/bolna/call-complete/route"

const mocks = vi.hoisted(() => ({
  createServiceClient: vi.fn(),
  findMemberByCallId: vi.fn(),
  recordMemberResponse: vi.fn(),
  sendSms: vi.fn(),
}))
vi.mock("../lib/sms/client", () => ({ sendSms: mocks.sendSms }))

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

  describe("loan_interest", () => {
    const note = {
      warehouse: "KSWC Bangarpet",
      loan_rupees: 22500,
      interest_rupees: 131,
      storage_charge_rupees: 150,
      pool_qty_for_loan: 67,
      loan_eligible_alone: false,
    }
    // update() resolves on .eq() for plain updates; the conditional "yes" write chains
    // .eq().or().select() and returns the rows it changed (none when another webhook won).
    function setup(row: object, changedRows: { id: string }[] = [{ id: "request-1" }]) {
      const find = vi.fn().mockReturnValue({ maybeSingle: async () => ({ data: row }) })
      const select = vi.fn().mockResolvedValue({ data: changedRows, error: null })
      const or = vi.fn().mockReturnValue({ select })
      const update = vi.fn().mockReturnValue(
        Object.assign(Promise.resolve({ error: null }), { eq: () => Object.assign(Promise.resolve({ error: null }), { or }) }),
      )
      mocks.createServiceClient.mockReturnValue({ from: () => ({ select: () => ({ eq: find }), update }) })
      mocks.findMemberByCallId.mockResolvedValue({ data: null, error: null })
      return Object.assign(update, { or })
    }
    const call = (loan: unknown) =>
      POST(webhook({ id: "exec-3", status: "completed", extracted_data: { loan_interest: loan }, conversation_duration: 50 }))
    const row = (over: object = {}) => ({
      id: "request-1", crop_id: "ragi", quantity_qtl: 15, farmer_id: "f1", loan_interest: null,
      options: { storage_note: note }, farmers: { phone: "+919876543210" }, ...over,
    })

    it("yes: saves it and sends one Kannada loan SMS", async () => {
      const update = setup(row())
      const response = await call("yes")
      expect(response.status).toBe(200)
      expect(update).toHaveBeenCalledWith({ call_duration_s: 50 })
      expect(update).toHaveBeenCalledWith({ loan_interest: "yes" })
      expect(update.or).toHaveBeenCalledWith("loan_interest.is.null,loan_interest.neq.yes")
      expect(mocks.sendSms).toHaveBeenCalledTimes(1)
      const arg = mocks.sendSms.mock.calls[0][0]
      expect(arg.kind).toBe("loan")
      expect(arg.to).toBe("+919876543210")
      expect(arg.body).toContain("KSWC Bangarpet")
    })

    it("fee not published: the SMS says it is not confirmed, never presents the proxy as this warehouse's fee", async () => {
      setup(row())
      await call("yes")
      const body = mocks.sendSms.mock.calls[0][0].body
      expect(body).toContain("ಗೋದಾಮು ಶುಲ್ಕ ಖಚಿತವಿಲ್ಲ")
      expect(body).not.toContain("ಗೋದಾಮು ಶುಲ್ಕ (")
    })

    it("fee published: the SMS states it plainly", async () => {
      setup(row({ options: { storage_note: { ...note, storage_charge_confirmed: true } } }))
      await call("yes")
      const body = mocks.sendSms.mock.calls[0][0].body
      expect(body).toContain("ಗೋದಾಮು ಶುಲ್ಕ (")
      expect(body).not.toContain("ಖಚಿತವಿಲ್ಲ")
    })

    it("no: saves it, sends nothing", async () => {
      const update = setup(row())
      await call("no")
      expect(update).toHaveBeenCalledWith({ loan_interest: "no", call_duration_s: 50 })
      expect(mocks.sendSms).not.toHaveBeenCalled()
    })

    it("yes without a storage_note: no SMS", async () => {
      setup(row({ options: {} }))
      expect((await call("yes")).status).toBe(200)
      expect(mocks.sendSms).not.toHaveBeenCalled()
    })

    it("repeat yes does not resend", async () => {
      setup(row({ loan_interest: "yes" }), [])
      await call("yes")
      expect(mocks.sendSms).not.toHaveBeenCalled()
    })

    it("concurrent yes: the webhook that changed no row sends nothing", async () => {
      // Both read loan_interest = null, but the conditional update matched no row for this one.
      setup(row(), [])
      expect((await call("yes")).status).toBe(200)
      expect(mocks.sendSms).not.toHaveBeenCalled()
    })

    it("SMS failure never fails the webhook", async () => {
      setup(row())
      mocks.sendSms.mockRejectedValue(new Error("gateway down"))
      expect((await call("yes")).status).toBe(200)
    })
  })

  it("unknown execution id: stores ids and extraction only, no phone or transcript, and returns 200", async () => {
    const insert = vi.fn().mockResolvedValue({ error: null })
    const find = vi.fn().mockReturnValue({ maybeSingle: async () => ({ data: null }) })
    mocks.createServiceClient.mockReturnValue({
      from: (table: string) => (table === "bolna_unmatched_webhooks" ? { insert } : { select: () => ({ eq: find }) }),
    })
    mocks.findMemberByCallId.mockResolvedValue({ data: null, error: null })

    const response = await POST(webhook({
      id: "ghost-1",
      agent_id: "agent-9",
      status: "completed",
      transcript: "secret words",
      telephony_data: { to_number: "+919876543210" },
      extracted_data: { loan_interest: "yes" },
    }))

    expect(response.status).toBe(200)
    expect(insert).toHaveBeenCalledWith({
      execution_id: "ghost-1",
      agent_id: "agent-9",
      extracted_data: { loan_interest: "yes" },
    })
  })
})
