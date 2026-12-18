import { beforeEach, describe, expect, it, vi } from "vitest"

// ---- fake Supabase: records filters, answers from in-memory tables ----
interface Filter { op: string; col: string; val: unknown }
interface State {
  villages: { id: string; fpo_id: string; district: string; taluk: string | null }[]
  farmers: { id: string; fpo_id: string; village_id: string; phone: string | null }[]
  weather: { district: string; date: string; rain_mm: number | null }[]
  alerts: { id: string; fpo_id: string; district: string; taluk: string | null; sent_on: string; recipients: number }[]
}
let state: State
let operatorRow: { fpo_id: string; read_only: boolean } | null = null
let nextId = 1

function matches(row: Record<string, unknown>, filters: Filter[]) {
  return filters.every((f) => {
    const v = row[f.col]
    if (f.op === "eq") return v === f.val
    if (f.op === "is") return v === f.val
    if (f.op === "in") return (f.val as unknown[]).includes(v)
    if (f.op === "gte") return String(v) >= String(f.val)
    if (f.op === "lte") return String(v) <= String(f.val)
    return true
  })
}

function table(name: string) {
  const filters: Filter[] = []
  let mode: "select" | "insert" | "update" | "delete" = "select"
  let payload: Record<string, unknown> = {}
  const rows = (): Record<string, unknown>[] =>
    (name === "weather_daily" ? state.weather : name === "weather_alerts" ? state.alerts : (state as never)[name]) as never
  const run = async () => {
    if (mode === "update") {
      rows().filter((r) => matches(r, filters)).forEach((r) => Object.assign(r, payload))
      return { data: null, error: null }
    }
    if (mode === "delete") {
      const keep = rows().filter((r) => !matches(r, filters))
      rows().splice(0, rows().length, ...keep)
      return { data: null, error: null }
    }
    return { data: rows().filter((r) => matches(r, filters)), error: null }
  }
  const q: Record<string, unknown> = {}
  q.select = () => q
  for (const op of ["eq", "is", "in", "gte", "lte"]) {
    q[op] = (col: string, val: unknown) => (filters.push({ op, col, val }), q)
  }
  q.order = () => q
  q.maybeSingle = async () => ({ data: (await run()).data?.[0] ?? null, error: null })
  q.insert = (v: Record<string, unknown>) => {
    mode = "insert"
    const dup = state.alerts.some(
      (a) => a.fpo_id === v.fpo_id && a.district === v.district && (a.taluk ?? "") === ((v.taluk as string | null) ?? "") && a.sent_on === v.sent_on
    )
    const single = async () => {
      if (dup) return { data: null, error: { code: "23505" } }
      const row = { id: `a${nextId++}`, ...v } as State["alerts"][number]
      state.alerts.push(row)
      return { data: { id: row.id }, error: null }
    }
    return { select: () => ({ single }) }
  }
  q.update = (v: Record<string, unknown>) => ((mode = "update"), (payload = v), q)
  q.delete = () => ((mode = "delete"), q)
  q.then = (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) => run().then(res, rej)
  return q
}
const fakeDb = () => ({ from: (n: string) => table(n) })

const authed = vi.fn()
vi.mock("@/lib/supabase/server", () => ({
  createServerClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: "user-1" } }, error: null }) },
    from: (n: string) => (n === "operators" ? { select: () => ({ eq: () => ({ single: async () => ({ data: operatorRow }) }) }) } : table(n)),
  }),
  createServiceClient: () => authed(),
}))
const sendSms = vi.fn()
vi.mock("@/lib/sms/client", () => ({ sendSms: (...a: unknown[]) => sendSms(...a) }))

const { previewWarning, sendWarning, getDistrictForecasts } = await import("@/lib/weather/alert")
const { weatherWarningSms, ucs2Segments } = await import("@/lib/sms/templates")
const { POST } = await import("@/app/api/weather-alerts/route")

const TODAY = new Date("2026-12-20T05:00:00Z") // 10:30 IST, 2026-12-20
const dayKey = (n: number) => new Date(Date.UTC(2026, 11, 20 + n)).toISOString().slice(0, 10)

beforeEach(() => {
  nextId = 1
  sendSms.mockReset().mockResolvedValue({ queued: true })
  authed.mockReset()
  operatorRow = { fpo_id: "fpo-1", read_only: false }
  state = {
    villages: [
      { id: "v1", fpo_id: "fpo-1", district: "Kolar", taluk: "Mulbagal" },
      { id: "v2", fpo_id: "fpo-1", district: "Kolar", taluk: "Malur" },
      { id: "v3", fpo_id: "fpo-2", district: "Kolar", taluk: "Mulbagal" }, // other FPO
    ],
    farmers: [
      { id: "f1", fpo_id: "fpo-1", village_id: "v1", phone: "+919800000001" },
      { id: "f2", fpo_id: "fpo-1", village_id: "v1", phone: "+919800000002" },
      { id: "f3", fpo_id: "fpo-1", village_id: "v2", phone: "+919800000003" },
      { id: "f4", fpo_id: "fpo-1", village_id: "v2", phone: null },
      { id: "f5", fpo_id: "fpo-2", village_id: "v3", phone: "+919800000005" },
    ],
    weather: [
      { district: "Kolar", date: dayKey(0), rain_mm: 2 },
      { district: "Kolar", date: dayKey(2), rain_mm: 70.4 },
      { district: "Kolar", date: dayKey(3), rain_mm: 80 },
      { district: "Kolar", date: dayKey(9), rain_mm: 200 }, // outside the 7-day window
    ],
    alerts: [],
  }
})

describe("weatherWarningSms", () => {
  it("builds Kannada + English text from the forecast and fits 3 SMS parts", () => {
    const t = weatherWarningSms({
      to: "+919800000001",
      district: "Kolar",
      heavyDays: [
        { date: "2026-12-22", rainMm: 70.4 },
        { date: "2026-12-23", rainMm: 80 },
        { date: "2026-12-24", rainMm: 90 },
        { date: "2026-12-25", rainMm: 90 },
      ],
    })
    expect(t.kind).toBe("weather")
    expect(t.body).toContain("Kolar")
    expect(t.body).toContain("22/12 70mm, 23/12 80mm, 24/12 90mm +1")
    expect(t.body).toContain("Heavy rain")
    expect(t.segments).toBe(ucs2Segments(t.body.length))
    expect(t.segments).toBeLessThanOrEqual(3)
  })
})

describe("forecast", () => {
  it("returns only the next 7 days and flags heavy ones", async () => {
    const [f] = await getDistrictForecasts(fakeDb() as never, ["Kolar"], TODAY)
    expect(f.days.map((d) => d.date)).toEqual([dayKey(0), dayKey(2), dayKey(3)])
    expect(f.days.map((d) => d.heavy)).toEqual([false, true, true])
  })
})

describe("previewWarning / sendWarning", () => {
  const args = (over: object = {}) => ({
    db: fakeDb() as never,
    fpoId: "fpo-1",
    userId: "user-1",
    district: "Kolar",
    taluk: null,
    today: TODAY,
    send: async ({ to, body, farmerId }: { to: string; body: string; farmerId: string }) =>
      sendSms({ to, body, farmerId }),
    ...over,
  })

  it("preview counts only this FPO's farmers with a phone, and shows the exact text", async () => {
    const p = await previewWarning(args())
    expect(p.recipients).toBe(3) // f1 f2 f3; not f4 (no phone), not f5 (other FPO)
    expect(p.heavyDays).toHaveLength(2)
    expect(p.body).toContain("22/12 70mm")
    expect(p.alreadySent).toBe(false)
    const taluk = await previewWarning(args({ taluk: "Mulbagal" }))
    expect(taluk.recipients).toBe(2)
  })

  it("sends to FPO farmers only, and records the alert", async () => {
    const r = await sendWarning(args())
    expect(r).toEqual({ ok: true, recipients: 3, sent: 3, failed: 0 })
    const phones = sendSms.mock.calls.map((c) => (c[0] as { to: string }).to).sort()
    expect(phones).toEqual(["+919800000001", "+919800000002", "+919800000003"])
    expect(state.alerts).toEqual([
      expect.objectContaining({ fpo_id: "fpo-1", district: "Kolar", taluk: null, sent_on: "2026-12-20", recipients: 3 }),
    ])
  })

  it("sends nothing when no heavy rain is forecast", async () => {
    state.weather = state.weather.filter((w) => (w.rain_mm ?? 0) < 60)
    const r = await sendWarning(args())
    expect(r).toEqual({ ok: false, error: "no_heavy_rain" })
    expect(sendSms).not.toHaveBeenCalled()
    expect(state.alerts).toHaveLength(0)
    expect((await previewWarning(args())).body).toBeNull()
  })

  it("allows one warning per FPO and region per IST day", async () => {
    expect((await sendWarning(args())).ok).toBe(true)
    sendSms.mockClear()
    expect(await sendWarning(args())).toEqual({ ok: false, error: "already_sent" })
    expect(sendSms).not.toHaveBeenCalled()
    expect((await previewWarning(args())).alreadySent).toBe(true)
    // a narrower region (taluk) and another day are separate
    expect((await sendWarning(args({ taluk: "Mulbagal" }))).ok).toBe(true)
    expect((await sendWarning(args({ today: new Date("2026-12-21T05:00:00Z") }))).ok).toBe(true)
  })

  it("one failed SMS does not stop the rest", async () => {
    sendSms
      .mockResolvedValueOnce({ queued: false })
      .mockRejectedValueOnce(new Error("boom"))
      .mockResolvedValueOnce({ queued: true })
    const r = await sendWarning(args())
    expect(r).toEqual({ ok: true, recipients: 3, sent: 1, failed: 2 })
    expect(sendSms).toHaveBeenCalledTimes(3)
    expect(state.alerts[0].recipients).toBe(1)
  })

  it("releases the day's claim when every SMS fails, so the operator can retry", async () => {
    sendSms.mockResolvedValue({ queued: false })
    expect(await sendWarning(args())).toEqual({ ok: false, error: "all_failed" })
    expect(state.alerts).toHaveLength(0)
  })
})

describe("POST /api/weather-alerts", () => {
  const post = (body: unknown) =>
    POST(new Request("http://localhost/api/weather-alerts", { method: "POST", body: JSON.stringify(body) }))

  it("refuses the read-only demo operator, preview and send", async () => {
    operatorRow = { fpo_id: "fpo-1", read_only: true }
    for (const confirm of [false, true]) {
      const res = await post({ district: "Kolar", confirm })
      expect(res.status).toBe(403)
      expect(await res.json()).toEqual({ error: "read_only" })
    }
    expect(authed).not.toHaveBeenCalled()
    expect(sendSms).not.toHaveBeenCalled()
  })

  it("rejects a bad body", async () => {
    expect((await post({})).status).toBe(400)
  })

  it("scopes the send to the operator's own FPO (ignores any fpo in the body)", async () => {
    authed.mockReturnValue(fakeDb())
    const res = await post({ district: "Kolar", confirm: true, fpo_id: "fpo-2" })
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ ok: true, sent: 3 })
    const phones = sendSms.mock.calls.map((c) => (c[0] as { to: string }).to)
    expect(phones).not.toContain("+919800000005")
    expect(state.alerts[0].fpo_id).toBe("fpo-1")
  })

  it("previews without sending or claiming the day", async () => {
    const res = await post({ district: "Kolar", taluk: "Mulbagal" })
    expect(await res.json()).toMatchObject({ recipients: 2, alreadySent: false })
    expect(sendSms).not.toHaveBeenCalled()
    expect(state.alerts).toHaveLength(0)
  })

  it("409 when already sent today", async () => {
    authed.mockReturnValue(fakeDb())
    await post({ district: "Kolar", confirm: true })
    const res = await post({ district: "Kolar", confirm: true })
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: "already_sent" })
  })
})
