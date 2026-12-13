import { describe, it, expect } from "vitest"
import { buildAdvice } from "../lib/advise/build-advice"
import { priceForQuality, freshnessFilter } from "../lib/calc/quality"
import { storageNote, loanTerms } from "../lib/calc/storage"
import { storeLoan } from "../lib/calc/options"
import { CALC_CONFIG, CROPS, SUPPORTED_CROPS } from "../lib/calc/config"
import { daysToSaleWeekEnd, kolkataMonth } from "../lib/calc/time"
import { groupPools } from "../lib/pooling/group"
import { poolConfirmSmsTemplate, validateTemplate } from "../lib/sms/templates"

const MONDAY = new Date("2026-11-23T05:00:00Z") // Monday in Asia/Kolkata

function mandi(id: string, crop: string, modal: number, min: number, max: number, km: number) {
  return {
    mandi_id: id,
    mandi_name: id,
    district: "Kolar",
    crop_id: crop,
    price_date: "2026-11-22",
    modal_price: modal,
    min_price: min,
    max_price: max,
    price_age_days: 1,
    commission_pct: null,
    distance_km: km,
  }
}

describe("quality grade (CALC_SPEC section 8)", () => {
  const local = mandi("Kolar", "ragi", 2000, 1800, 2200, 10)
  const run = (quality?: "good" | "medium" | "low") =>
    buildAdvice({
      crop: "ragi", qtl: 15, debt: 0, localMandi: local, farCandidates: [], forecast: null,
      openRequests: [], quality, today: MONDAY,
    }).ranked.all.find((o) => o.id === "sell_local")!.netRs

  it("good = max, medium = modal (Case A), low = min", () => {
    expect(run("good")).toBe(31840) // 15*2200 = 33000 - 660 - 500
    expect(run("medium")).toBe(28900)
    expect(run(undefined)).toBe(28900)
    expect(run("low")).toBe(25960) // 15*1800 = 27000 - 540 - 500
  })

  it("falls back to modal when min/max are missing", () => {
    expect(priceForQuality({ modalPrice: 2000 }, "good")).toBe(2000)
    expect(priceForQuality({ modalPrice: 2000, minPrice: null }, "low")).toBe(2000)
  })
})

describe("freshness filter (CALC_SPEC section 9)", () => {
  const local = mandi("Kolar", "tomato", 1500, 1200, 1800, 10)
  const far = mandi("Bangarpet", "tomato", 2000, 1700, 2300, 40)
  const run = (daysSinceHarvest?: number) =>
    buildAdvice({
      crop: "tomato", qtl: 15, debt: 0, localMandi: local, farCandidates: [far], forecast: null,
      openRequests: [], daysSinceHarvest, today: MONDAY,
    })
  const ids = (r: ReturnType<typeof run>) => r.ranked.all.map((o) => o.id)

  it("Monday: a pool can wait 6 days", () => {
    expect(daysToSaleWeekEnd(MONDAY)).toBe(6)
  })

  it("stale lot (9 days, shelf life 11) loses the pooled truck, keeps alone and local", () => {
    const r = run(9)
    expect(ids(r)).not.toContain("sell_far_pooled")
    expect(ids(r)).toContain("sell_far_alone")
    expect(ids(r)).toContain("sell_local")
    expect(r.freshness?.removed).toEqual(["sell_far_pooled"])
    expect(r.ranked.poolAvailable).toBe(false)
  })

  it("fresh lot (4 days) and not-asked keep every option", () => {
    expect(ids(run(4))).toContain("sell_far_pooled")
    expect(run(4).freshness?.removed).toEqual([])
    expect(ids(run(undefined))).toContain("sell_far_pooled")
    expect(run(undefined).freshness).toBeNull()
  })

  it("older than the shelf life leaves only sell_local", () => {
    expect(ids(run(30))).toEqual(["sell_local"])
  })

  it("no filter for a crop without a sourced shelf life", () => {
    expect(freshnessFilter({ crop: "tur", daysSinceHarvest: 40, daysToSaleWeekEnd: 6, ids: ["sell_far_pooled"] })).toBeNull()
    expect(freshnessFilter({ crop: "ragi", daysSinceHarvest: 40, daysToSaleWeekEnd: 6, ids: ["sell_far_pooled"] })).toBeNull()
  })
})

describe("storage_note and warehouse loan (CALC_SPEC section 10)", () => {
  const wh = { name: "KSWC Bangarpet", distanceKm: 12.4 }

  it("small lot: loan below minimum, says how much to pool", () => {
    const n = storageNote({ qtl: 15, priceRsPerQtl: 2000, debt: 0, warehouse: wh })
    expect(n.loanRs).toBe(22500) // 0.75 * 30000
    expect(n.interestRs).toBe(131) // 22500 * 0.07 / 12 = 131.25
    expect(n.storageChargeRs).toBe(378) // default 25.18 per qtl-month: 377.7
    expect(n.storageChargeConfirmed).toBe(false) // no published fee: proxy rate
    expect(storageNote({ qtl: 15, priceRsPerQtl: 2000, debt: 0, warehouse: { ...wh, chargePerQtPerMonth: 25.18 } }).storageChargeConfirmed).toBe(true)
    expect(n.loanEligibleAlone).toBe(false)
    expect(n.poolQtyForLoan).toBe(67)
    expect(n.distanceKm).toBe(12)
    expect(n.loanCoversDebt).toBeUndefined()
    expect(n.say).toContain("67 quintals")
  })

  it("debt adds loan_covers_debt", () => {
    expect(storageNote({ qtl: 15, priceRsPerQtl: 2000, debt: 20000, warehouse: wh }).loanCoversDebt).toBe(true)
    expect(storageNote({ qtl: 15, priceRsPerQtl: 2000, debt: 30000, warehouse: wh }).loanCoversDebt).toBe(false)
  })

  it("a pooled ragi deposit reaches LOAN_MIN", () => {
    const pooled = loanTerms(67, 2000)
    expect(pooled.loan).toBeGreaterThanOrEqual(CALC_CONFIG.LOAN_MIN)
    expect(pooled.loanEligibleAlone).toBe(true)
    expect(loanTerms(66, 2000).loan).toBeLessThan(CALC_CONFIG.LOAN_MIN)
  })

  it("buildAdvice gives the note for a storable crop even without a forecast; ranking unchanged", () => {
    const local = mandi("Kolar", "ragi", 2000, 1800, 2200, 10)
    const base = { crop: "ragi", qtl: 15, debt: 0, localMandi: local, farCandidates: [], forecast: null, openRequests: [], today: MONDAY }
    const with_ = buildAdvice({ ...base, warehouse: wh })
    const without = buildAdvice(base)
    expect(with_.storageNote?.warehouse).toBe("KSWC Bangarpet")
    expect(without.storageNote).toBeNull()
    expect(with_.ranked.all.map((o) => o.id)).toEqual(without.ranked.all.map((o) => o.id))
  })

  it("store_loan option and storage_note agree on the loan", () => {
    const opt = storeLoan({
      qtl: 15, priceRsPerQtl: 2000, priceAgeDays: 1, r10: -0.03, r50: 0.06, r90: 0.12,
      yearsOfData: 3, storageLossPctPerMonth: 0.005,
    })
    expect(opt.loanRs).toBe(22500)
    expect(opt.poolQtyForLoan).toBe(67)
  })

  it("tomato and mango get no storage_note", () => {
    for (const crop of ["tomato", "mango"]) {
      const local = mandi("Kolar", crop, 2000, 1800, 2200, 10)
      const r = buildAdvice({ crop, qtl: 15, debt: 0, localMandi: local, farCandidates: [], forecast: null, openRequests: [], warehouse: wh, today: MONDAY })
      expect(r.storageNote).toBeNull()
    }
  })
})

describe("warehouse pool for ragi at a realistic price", () => {
  const prices = [{ mandiId: "m1", name: "Kolar", cropId: "ragi", lat: 13.13, lng: 78.13, priceRsPerQtl: 2000, priceAgeDays: 1 }]
  const warehouses = [{ id: "w1", name: "KSWC Bangarpet", lat: 13.13, lng: 78.13, wdraRegistered: true }]
  const r = (id: string, qty: number) => ({
    id, fpoId: "f1", cropId: "ragi", quantityQtls: qty, lat: 13.1, lng: 78.1, saleWeek: "2026-11-23", poolInterest: true,
  })

  it("four farmers, 68 qtl at ₹2000: one warehouse pool whose loan reaches LOAN_MIN", () => {
    const { pools, unassigned } = groupPools({
      requests: [r("a", 17), r("b", 17), r("c", 17), r("d", 17)], mandiPrices: prices, warehouses,
    })
    expect(unassigned).toEqual([])
    expect(pools).toHaveLength(1)
    expect(pools[0]).toMatchObject({ type: "warehouse", totalQtls: 68, targetWarehouseId: "w1" })
    expect(loanTerms(pools[0].totalQtls, 2000).loan).toBeGreaterThanOrEqual(CALC_CONFIG.LOAN_MIN)
  })

  it("63 qtl is below the loan minimum at ₹2000, so the truck rule still applies", () => {
    const { pools, unassigned } = groupPools({
      requests: [r("a", 21), r("b", 21), r("c", 21)], mandiPrices: prices, warehouses,
    })
    expect(pools.map((p) => p.type)).toEqual(["truck"])
    expect(unassigned).toHaveLength(1)
  })

  it("confirm SMS carries the warehouse name in Kannada only", () => {
    const t = poolConfirmSmsTemplate({ to: "+919999999999", crop: "ರಾಗಿ", pickupDate: "2026-11-27", pickupPlace: "Mulbagal bus stand", warehouseName: "KSWC Bangarpet" })
    expect(t.body).toContain("ಗೋದಾಮು: KSWC Bangarpet")
    expect(validateTemplate(t).ok).toBe(true)
  })
})

describe("crop table", () => {
  it("mango is on, not storable, seasonal; tur is off but kept", () => {
    expect(CROPS.mango).toMatchObject({ active: true, storable: false, transitLossPct: 0.025 })
    expect(CROPS.mango.seasonMonths).toContain(5)
    expect(CROPS.mango.seasonMonths).not.toContain(12)
    expect(SUPPORTED_CROPS).not.toContain("tur")
    expect(kolkataMonth(MONDAY)).toBe(11)
  })
})
