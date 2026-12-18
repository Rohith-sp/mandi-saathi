import { describe, it, expect, vi, beforeEach } from "vitest"
import { kolkataSaleWeek } from "../lib/calc/time"
import { buildAdvice, toApiOption } from "../lib/advise/build-advice"
import { adviseRequestId, uuidV5 } from "../lib/advise/request-id"

const mocks = vi.hoisted(() => ({
  resolveVillage: vi.fn(),
  loadPricesWithForecast: vi.fn(),
  loadOpenRequestsForPool: vi.fn(),
  loadWarehouseForAdvice: vi.fn(),
  upsertFarmer: vi.fn(),
  saveSaleRequest: vi.fn(),
  sendSms: vi.fn(),
  getRainOutlook: vi.fn(),
  afterTasks: [] as (() => unknown)[],
}))

vi.mock("next/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/server")>()
  return { ...actual, after: (fn: () => unknown) => mocks.afterTasks.push(fn) }
})

vi.mock("../lib/supabase/server", () => ({
  createServiceClient: () => ({}),
}))

vi.mock("../lib/data/advise", () => ({
  resolveVillage: mocks.resolveVillage,
  loadPricesWithForecast: mocks.loadPricesWithForecast,
  loadOpenRequestsForPool: mocks.loadOpenRequestsForPool,
  loadWarehouseForAdvice: mocks.loadWarehouseForAdvice,
  upsertFarmer: mocks.upsertFarmer,
  saveSaleRequest: mocks.saveSaleRequest,
}))

vi.mock("../lib/data/weather", () => ({
  getRainOutlook: mocks.getRainOutlook,
}))

vi.mock("../lib/sms/client", () => ({
  sendSms: mocks.sendSms,
}))

import { GET, POST } from "../app/api/advise/route"

describe("kolkataSaleWeek", () => {
  it("returns Monday in Asia/Kolkata regardless of UTC day", () => {
    // 2026-11-28T20:00:00Z is 2026-11-29T01:30:00+05:30 (Sunday IST); Monday is 2026-11-23
    expect(kolkataSaleWeek(new Date("2026-11-28T20:00:00Z"))).toBe("2026-11-23")
    // 2026-11-23T00:30:00+05:30 is Monday IST
    expect(kolkataSaleWeek(new Date("2026-11-22T19:00:00Z"))).toBe("2026-11-23")
  })
})

describe("buildAdvice + toApiOption", () => {
  it("preserves far mandi price_date on sell_far_* options", () => {
    const localMandi = {
      mandi_id: "m1",
      mandi_name: "Kolar",
      district: "Kolar",
      crop_id: "ragi",
      price_date: "2026-11-27",
      modal_price: 2000,
      price_age_days: 1,
      commission_pct: null,
      distance_km: 12,
    }
    const farMandi = {
      mandi_id: "m2",
      mandi_name: "Chintamani",
      district: "Chikkaballapur",
      crop_id: "ragi",
      price_date: "2026-11-26",
      modal_price: 2300,
      price_age_days: 2,
      commission_pct: null,
      distance_km: 55,
    }

    const advice = buildAdvice({
      crop: "ragi",
      qtl: 15,
      debt: 20000,
      localMandi,
      farCandidates: [farMandi],
      forecast: { r10: -0.03, r50: 0.06, r90: 0.12, years_of_data: 3 },
      openRequests: [{ id: "r1", quantity_qtl: 35, location: null, sale_week: "2026-11-23" }],
      today: new Date("2026-11-28T10:00:00Z"),
    })

    const apiOptions = advice.ranked.spoken.map((o) => toApiOption(o, localMandi))
    const pooled = apiOptions.find((o) => o.id === "sell_far_pooled")
    const local = apiOptions.find((o) => o.id === "sell_local")

    expect(pooled?.price_date).toBe("2026-11-26")
    expect(pooled?.net_rupees).toBe(33015)
    expect(local?.price_date).toBe("2026-11-27")
    expect(local?.net_rupees).toBe(28900)
    expect(advice.ranked.all.some((option) => option.id === "store_loan")).toBe(false)
    expect(advice.debtNote?.gapPerQtls).toBe(274)
  })
})

describe("POST /api/advise", () => {
  const SECRET = "test-bolna-secret"

  beforeEach(() => {
    vi.clearAllMocks()
    mocks.afterTasks.length = 0
    mocks.getRainOutlook.mockResolvedValue({ district: "Kolar", heavyRainDates: [], totalMm: 0 })
    process.env.BOLNA_TOOL_SECRET = SECRET
  })

  // Required farmer answers. medium = modal price, so golden numbers are unchanged.
  const ANSWERS = { quality: "medium", days_since_harvest: 0, debt_rupees: 0 }
  function makeReq(body: object, secret: string | null = SECRET): Request {
    const headers: Record<string, string> = { "Content-Type": "application/json" }
    if (secret !== null) headers["x-api-secret"] = secret
    return new Request("http://localhost/api/advise", {
      method: "POST",
      headers,
      body: JSON.stringify({ ...ANSWERS, ...body }),
    })
  }

  it("returns 401 when secret is missing or wrong", async () => {
    const res = await POST(makeReq({ crop: "ragi", quantity_quintals: 15, village: "Mulbagal" }, "wrong"))
    expect(res.status).toBe(401)
  })

  it("returns 400 invalid_quantity when q = 0", async () => {
    const res = await POST(makeReq({ crop: "ragi", quantity_quintals: 0, village: "Mulbagal" }))
    expect(res.status).toBe(400)
    const json = await res.json()
    expect(json.error).toBe("invalid_quantity")
  })

  it("returns 200 unsupported_crop for unknown crop", async () => {
    const res = await POST(makeReq({ crop: "wheat", quantity_quintals: 15, village: "Mulbagal" }))
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.status).toBe("unsupported_crop")
    expect(json.supported_crops).toContain("ragi")
  })

  it("passes taluk/district hints through and treats Bolna's empty values as absent", async () => {
    mocks.resolveVillage.mockResolvedValue(null)
    const res = await POST(
      makeReq({ crop: "ragi", quantity_quintals: "15", village: "Hosahalli", taluk: " Malur ", district: "" })
    )
    expect(res.status).toBe(200)
    expect(mocks.resolveVillage).toHaveBeenLastCalledWith(
      expect.objectContaining({ villageName: "Hosahalli", taluk: "Malur", district: undefined })
    )
    await POST(makeReq({ crop: "ragi", quantity_quintals: 15, village: "Hosahalli", taluk: "None" }))
    expect(mocks.resolveVillage).toHaveBeenLastCalledWith(expect.objectContaining({ taluk: undefined }))
  })

  it("returns 200 needs_clarification when village not found", async () => {
    mocks.resolveVillage.mockResolvedValue(null)
    const res = await POST(makeReq({ crop: "ragi", quantity_quintals: 15, village: "UnknownVillage" }))
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.status).toBe("needs_clarification")
    expect(json.field).toBe("village")
  })

  it("returns 200 no_price when no fresh mandi prices exist", async () => {
    mocks.resolveVillage.mockResolvedValue({
      id: "v1",
      name: "Mulbagal",
      district: "Kolar",
      location: { lat: 13.16, lng: 78.39 },
      fpo_id: "fpo1",
    })
    mocks.loadPricesWithForecast.mockResolvedValue({ prices: [], localForecast: null })
    mocks.loadOpenRequestsForPool.mockResolvedValue([])
    const res = await POST(makeReq({ crop: "ragi", quantity_quintals: 15, village: "Mulbagal" }))
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.status).toBe("no_price")
  })

  /** Golden Case A (CALC_SPEC): ragi 15 qtl, Kolar local, Chintamani far, 35 qtl open nearby. */
  function setupCaseA() {
      mocks.loadWarehouseForAdvice.mockResolvedValue({ name: "Test Warehouse", distanceKm: 0 })
      mocks.resolveVillage.mockResolvedValue({
        id: "v1",
        name: "Mulbagal",
        district: "Kolar",
        location: { lat: 13.16, lng: 78.39 },
        fpo_id: "fpo1",
      })
      mocks.loadPricesWithForecast.mockResolvedValue({ localForecast: { r10: -0.03, r50: 0.06, r90: 0.12, years_of_data: 3 }, prices: [
        {
          mandi_id: "m1",
          mandi_name: "Kolar",
          district: "Kolar",
          crop_id: "ragi",
          price_date: "2026-11-27",
          modal_price: 2000,
          price_age_days: 1,
          commission_pct: null,
          distance_km: 12,
        },
        {
          mandi_id: "m2",
          mandi_name: "Chintamani",
          district: "Chikkaballapur",
          crop_id: "ragi",
          price_date: "2026-11-27",
          modal_price: 2300,
          price_age_days: 1,
          commission_pct: null,
          distance_km: 55,
        },
      ] })
      mocks.loadOpenRequestsForPool.mockResolvedValue([
        { id: "r1", quantity_qtl: 35, location: null, sale_week: "2026-11-23" },
      ])
      mocks.upsertFarmer.mockResolvedValue("farmer-1")
      mocks.saveSaleRequest.mockResolvedValue(undefined)
      mocks.sendSms.mockResolvedValue({ queued: true })
  }

  it("returns 200 ok with golden Case A numbers and snake_case debt_note", async () => {
    setupCaseA()

    const res = await POST(
      makeReq({
        crop: "ragi",
        quantity_quintals: "15",
        village: "Mulbagal",
        debt_rupees: "20000",
        caller_phone: "+919800000001",
        call_id: "call-1",
      })
    )
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.status).toBe("ok")
    expect(json.request_id).toBe(adviseRequestId("call-1"))
    expect(json.pool_available).toBe(true)
    expect(json.sms_queued).toBe(true)
    // all options, sorted by net, with spoken flags
    expect(
      json.options.map((o: { id: string; net_rupees: number; spoken: boolean }) => [
        o.id,
        o.net_rupees,
        o.spoken,
      ])
    ).toEqual([
      ["sell_far_pooled", 33015, true],
      ["sell_far_alone", 31160, true],
      ["store_loan", 29499, false],
      ["sell_local", 28900, true],
    ])
    expect(json.debt_note).toEqual({
      gap_per_qtl: 274,
      best_option_id: "sell_far_pooled",
    })

    // side effects deferred to after(): nothing persisted before the response
    expect(mocks.upsertFarmer).not.toHaveBeenCalled()
    expect(mocks.sendSms).not.toHaveBeenCalled()
    expect(mocks.loadOpenRequestsForPool).toHaveBeenCalledWith(
      expect.objectContaining({ excludeCallId: "call-1", radiusKm: 15 })
    )
    expect(mocks.afterTasks).toHaveLength(1)
    await mocks.afterTasks[0]()
    expect(mocks.saveSaleRequest).toHaveBeenCalledWith(
      expect.objectContaining({ id: json.request_id, callId: "call-1", farmerId: "farmer-1" })
    )
    expect(mocks.sendSms).toHaveBeenCalledTimes(1) // Kannada advice SMS only
  })

  it("adds rain_note when heavy rain is forecast, without changing the ranking", async () => {
    setupCaseA()
    mocks.getRainOutlook.mockResolvedValue({ district: "Kolar", heavyRainDates: ["2026-12-17", "2026-12-18"], totalMm: 151.2 })
    const res = await POST(makeReq({ crop: "ragi", quantity_quintals: "15", village: "Mulbagal" }))
    const json = await res.json()
    expect(json.rain_note).toEqual({
      district: "Kolar",
      heavy_rain_dates: ["2026-12-17", "2026-12-18"],
      total_mm: 151.2,
      say: "Heavy rain, 64.5 mm or more in a day, is forecast in Kolar district on 17 Dec and 18 Dec.",
    })
    expect(json.options.map((o: { id: string }) => o.id)).toEqual(["sell_far_pooled", "sell_far_alone", "store_loan", "sell_local"])
    expect(mocks.getRainOutlook).toHaveBeenCalledWith(expect.objectContaining({ district: "Kolar", days: 7 }))
  })

  it("weather failure never fails advice: rain_note is null", async () => {
    setupCaseA()
    mocks.getRainOutlook.mockRejectedValue(new Error("db down"))
    const res = await POST(makeReq({ crop: "ragi", quantity_quintals: "15", village: "Mulbagal" }))
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.status).toBe("ok")
    expect(json.rain_note).toBeNull()
  })

  it("normalizes crop case, defers nothing without caller_phone, sms_queued=false", async () => {
    mocks.resolveVillage.mockResolvedValue({
      id: "v1",
      name: "Mulbagal",
      district: "Kolar",
      location: { lat: 13.16, lng: 78.39 },
      fpo_id: "fpo1",
    })
    mocks.loadPricesWithForecast.mockResolvedValue({
      localForecast: null,
      prices: [
        {
          mandi_id: "m1",
          mandi_name: "Kolar",
          district: "Kolar",
          crop_id: "ragi",
          price_date: "2026-11-27",
          modal_price: 2000,
          price_age_days: 1,
          commission_pct: null,
          distance_km: 12,
        },
      ],
    })
    mocks.loadOpenRequestsForPool.mockResolvedValue([])
    const res = await POST(makeReq({ crop: " Ragi ", quantity_quintals: 15, village: "Mulbagal" }))
    const json = await res.json()
    expect(json.status).toBe("ok")
    expect(json.crop).toBe("ragi")
    expect(json.sms_queued).toBe(false)
    expect(mocks.afterTasks).toHaveLength(0)
  })

  it("SMS failure in after() does not throw", async () => {
    mocks.resolveVillage.mockResolvedValue({
      id: "v1",
      name: "Mulbagal",
      district: "Kolar",
      location: { lat: 13.16, lng: 78.39 },
      fpo_id: "fpo1",
    })
    mocks.loadPricesWithForecast.mockResolvedValue({
      localForecast: null,
      prices: [
        {
          mandi_id: "m1",
          mandi_name: "Kolar",
          district: "Kolar",
          crop_id: "ragi",
          price_date: "2026-11-27",
          modal_price: 2000,
          price_age_days: 1,
          commission_pct: null,
          distance_km: 12,
        },
      ],
    })
    mocks.loadOpenRequestsForPool.mockResolvedValue([])
    mocks.upsertFarmer.mockRejectedValue(new Error("db down"))
    mocks.sendSms.mockRejectedValue(new Error("gateway down"))
    const res = await POST(
      makeReq({ crop: "ragi", quantity_quintals: 15, village: "Mulbagal", caller_phone: "+919800000001" })
    )
    expect((await res.json()).sms_queued).toBe(true)
    await expect(mocks.afterTasks[0]()).resolves.toBeUndefined()
  })
})

describe("GET /api/advise (warm-up)", () => {
  it("returns 204 with no body", async () => {
    const res = GET()
    expect(res.status).toBe(204)
    expect(await res.text()).toBe("")
  })
})

describe("adviseRequestId", () => {
  it("uuid v5 matches the RFC 4122 DNS example", () => {
    // uuid v5 of "www.example.com" in the DNS namespace
    expect(uuidV5("www.example.com", "6ba7b810-9dad-11d1-80b4-00c04fd430c8")).toBe(
      "2ed6657d-e927-568b-95e1-2665a8aea6a2"
    )
  })
  it("is stable per call_id, random without one", () => {
    const a = adviseRequestId("bolna-exec-1")
    expect(adviseRequestId("bolna-exec-1")).toBe(a)
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    expect(adviseRequestId("bolna-exec-2")).not.toBe(a)
    expect(adviseRequestId(null)).not.toBe(adviseRequestId(null))
  })
})

describe("upsertFarmer", () => {
  function fakeSupabase() {
    const upsert = vi.fn(() => ({
      select: () => ({ single: async () => ({ data: { id: "f1" }, error: null }) }),
    }))
    return { upsert, client: { from: () => ({ upsert }) } }
  }

  it("omits null village_id/fpo_id so existing values are not cleared", async () => {
    const actual = await vi.importActual<typeof import("../lib/data/advise")>("../lib/data/advise")
    const { upsert, client } = fakeSupabase()
    const id = await actual.upsertFarmer({
      supabase: client as never,
      phone: "+919800000001",
      villageId: "v1",
      fpoId: null,
    })
    expect(id).toBe("f1")
    expect(upsert).toHaveBeenCalledWith(
      { phone: "+919800000001", village_id: "v1" },
      { onConflict: "phone" }
    )
  })
})

describe("POST /api/advise: M4 statuses and fields", () => {
  const SECRET = "test-bolna-secret"
  const village = { id: "v1", name: "Mulbagal", district: "Kolar", location: { lat: 13.16, lng: 78.39 }, fpo_id: "fpo1" }
  const req = (body: object) =>
    new Request("http://localhost/api/advise", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-secret": SECRET },
      body: JSON.stringify({ quality: "medium", days_since_harvest: 0, debt_rupees: 0, ...body }),
    })
  const localRow = {
    mandi_id: "m1", mandi_name: "Kolar", district: "Kolar", crop_id: "ragi", price_date: "2026-11-27",
    modal_price: 2000, min_price: 1800, max_price: 2200, price_age_days: 1, commission_pct: null, distance_km: 12,
  }

  beforeEach(() => {
    vi.clearAllMocks()
    mocks.afterTasks.length = 0
    mocks.getRainOutlook.mockResolvedValue({ district: "Kolar", heavyRainDates: [], totalMm: 0 })
    process.env.BOLNA_TOOL_SECRET = SECRET
    mocks.resolveVillage.mockResolvedValue(village)
    mocks.loadOpenRequestsForPool.mockResolvedValue([])
    mocks.loadWarehouseForAdvice.mockResolvedValue({ name: "KSWC Bangarpet", distanceKm: 9.6 })
  })

  it("refuses tur as unsupported_crop and lists mango", async () => {
    const json = await (await POST(req({ crop: "tur", quantity_quintals: 5, village: "Mulbagal" }))).json()
    expect(json.status).toBe("unsupported_crop")
    expect(json.supported_crops).toContain("mango")
    expect(json.supported_crops).not.toContain("tur")
  })

  it("mango with no fresh price: off_season in December, no_price in June", async () => {
    mocks.loadPricesWithForecast.mockResolvedValue({ prices: [], localForecast: null })
    vi.useFakeTimers({ toFake: ["Date"] })
    try {
      vi.setSystemTime(new Date("2026-12-13T05:00:00Z"))
      const off = await (await POST(req({ crop: "mango", quantity_quintals: 10, village: "Mulbagal" }))).json()
      expect(off).toEqual({ status: "off_season", crop: "mango" })
      vi.setSystemTime(new Date("2026-06-10T05:00:00Z"))
      const inSeason = await (await POST(req({ crop: "mango", quantity_quintals: 10, village: "Mulbagal" }))).json()
      expect(inSeason.status).toBe("no_price")
    } finally {
      vi.useRealTimers()
    }
  })

  it("returns storage_note for ragi, picks price by quality, echoes quality and days", async () => {
    mocks.loadPricesWithForecast.mockResolvedValue({ prices: [localRow], localForecast: null })
    const json = await (
      await POST(req({ crop: "ragi", quantity_quintals: 15, village: "Mulbagal", quality: "Good", days_since_harvest: "3", debt_rupees: 20000 }))
    ).json()
    expect(json.status).toBe("ok")
    expect(json.quality).toBe("good")
    expect(json.days_since_harvest).toBe(3)
    expect(json.options.find((o: { id: string }) => o.id === "sell_local").net_rupees).toBe(31840)
    expect(json.storage_note).toMatchObject({
      warehouse: "KSWC Bangarpet",
      distance_km: 10,
      loan_rupees: 24750, // 0.75 * 15 * 2200
      loan_eligible_alone: false,
      pool_qty_for_loan: 61, // ceil(100000 / (0.75 * 2200)), graded price
      loan_covers_debt: true,
    })
    expect(json.freshness_note).toBeNull()
  })

  it("every farmer answer is required: empty or unknown asks again, 0 debt is an answer", async () => {
    mocks.loadPricesWithForecast.mockResolvedValue({ prices: [localRow], localForecast: null })
    const base = { crop: "ragi", quantity_quintals: 15, village: "Mulbagal" }
    const ask = async (extra: object) => (await (await POST(req({ ...base, ...extra }))).json())
    expect(await ask({ quality: "" })).toEqual({ status: "needs_clarification", field: "quality" })
    expect(await ask({ quality: "excellent" })).toEqual({ status: "needs_clarification", field: "quality" })
    expect(await ask({ days_since_harvest: "None" })).toEqual({ status: "needs_clarification", field: "days_since_harvest" })
    expect(await ask({ debt_rupees: "" })).toEqual({ status: "needs_clarification", field: "debt_rupees" })
    expect(mocks.resolveVillage).not.toHaveBeenCalled()
    const ok = await ask({ debt_rupees: "0" })
    expect(ok.status).toBe("ok")
    expect(ok.quality).toBe("medium")
    expect(ok.days_since_harvest).toBe(0)
    expect(ok.debt_note).toBeNull()
    expect(ok.options.find((o: { id: string }) => o.id === "sell_local").net_rupees).toBe(28900)
  })

  it("no storage_note when no warehouse is in reach, and none for tomato", async () => {
    mocks.loadPricesWithForecast.mockResolvedValue({ prices: [localRow], localForecast: null })
    mocks.loadWarehouseForAdvice.mockResolvedValue(undefined)
    const ragi = await (await POST(req({ crop: "ragi", quantity_quintals: 15, village: "Mulbagal" }))).json()
    expect(ragi.storage_note).toBeNull()
    mocks.loadPricesWithForecast.mockResolvedValue({ prices: [{ ...localRow, crop_id: "tomato" }], localForecast: null })
    const tomato = await (await POST(req({ crop: "tomato", quantity_quintals: 15, village: "Mulbagal" }))).json()
    expect(tomato.storage_note).toBeNull()
  })
})

describe("POST /api/advise DB failure", () => {
  it("returns 200 temporary_error instead of a 500 when the village lookup throws", async () => {
    vi.stubEnv("BOLNA_TOOL_SECRET", "test-secret")
    mocks.resolveVillage.mockRejectedValue(new Error("db down"))
    const res = await POST(new Request("http://localhost/api/advise", {
      method: "POST",
      headers: { "x-api-secret": "test-secret" },
      body: JSON.stringify({
        crop: "ragi", quantity_quintals: "10", village: "Kolar",
        quality: "good", days_since_harvest: "3", debt_rupees: "0",
      }),
    }))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ status: "temporary_error" })
  })
})
