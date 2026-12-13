import { describe, it, expect } from "vitest"
import { CALC_CONFIG, SUPPORTED_CROPS, CROPS } from "../lib/calc/config"
import {
  sellLocal,
  sellFarAlone,
  sellFarPooled,
  storeLoan,
  roundRs,
  sayAmount,
  trips,
  truckCost,
} from "../lib/calc/options"
import {
  saleConfidence,
  storeLoanConfidence,
  capPooledConfidence,
} from "../lib/calc/confidence"
import { rankOptions, debtNote } from "../lib/calc/rank"
import { kolkataISOWeek } from "../lib/calc/time"

describe("calc config", () => {
  it("exposes the documented default constants", () => {
    expect(CALC_CONFIG.COMMISSION_PCT).toBe(0.02)
    expect(CALC_CONFIG.LOCAL_TRIP_COST).toBe(500)
    expect(CALC_CONFIG.TRUCK_BASE_COST).toBe(1000)
    expect(CALC_CONFIG.TRUCK_CAPACITY_QTL).toBe(50)
    expect(CALC_CONFIG.POOL_MIN_FILL).toBe(0.6)
    expect(CALC_CONFIG.LOAN_MIN).toBe(100000)
  })

  it("lists the supported crops", () => {
    expect(SUPPORTED_CROPS).toContain("ragi")
    expect(SUPPORTED_CROPS).toContain("mango")
    expect(SUPPORTED_CROPS).not.toContain("tur") // off in M4, row kept
    expect(CROPS.tur).toBeDefined()
    expect(CROPS.mango.storable).toBe(false)
    expect(SUPPORTED_CROPS).toContain("tomato")
    expect(CROPS.ragi.storable).toBe(true)
    expect(CROPS.tomato.storable).toBe(false)
  })
})

describe("helpers", () => {
  it("trips ceilings quantity to local-trip capacity", () => {
    expect(trips(15)).toBe(1)
    expect(trips(20)).toBe(1)
    expect(trips(21)).toBe(2)
    expect(trips(50)).toBe(3)
  })

  it("truckCost is base + per-km", () => {
    expect(truckCost(55)).toBe(1000 + 30 * 55) // 2650
    expect(truckCost(40)).toBe(1000 + 30 * 40) // 2200
  })

  it("roundRs rounds to whole rupees", () => {
    expect(roundRs(28900.4)).toBe(28900)
    expect(roundRs(28900.5)).toBe(28901)
  })

  it("sayAmount rounds to nearest ₹100", () => {
    expect(sayAmount(28900)).toBe(28900)
    expect(sayAmount(31160)).toBe(31200)
    expect(sayAmount(33015)).toBe(33000)
  })
})

describe("Case A — ragi, 15 qtl (golden)", () => {
  // P_local = 2000, P_far = 2300, d = 55 km, poolQty = 50,
  // forecast r = (-0.03, +0.06, +0.12), prices 1 day old.
  const qtl = 15
  const priceLocal = 2000
  const priceFar = 2300
  const distanceKm = 55
  const poolQty = 50
  const priceAgeDays = 1

  const local = sellLocal({
    qtl,
    mandi: "Kolar",
    priceRsPerQtl: priceLocal,
    priceAgeDays,
  })

  const farAlone = sellFarAlone({
    qtl,
    mandi: "Chintamani",
    priceRsPerQtl: priceFar,
    priceAgeDays,
    distanceKm,
    transitLossPct: CROPS.ragi.transitLossPct,
  })

  const farPooled = sellFarPooled({
    qtl,
    mandi: "Chintamani",
    priceRsPerQtl: priceFar,
    priceAgeDays,
    distanceKm,
    transitLossPct: CROPS.ragi.transitLossPct,
    poolQty,
    poolBasis: "observed",
  })

  const store = storeLoan({
    qtl,
    priceRsPerQtl: priceLocal,
    priceAgeDays,
    r10: -0.03,
    r50: 0.06,
    r90: 0.12,
    yearsOfData: 3,
    storageLossPctPerMonth: 0.005,
  })

  it("charges the warehouse tariff and estimated delivery and collection costs", () => {
    const fartherStore = storeLoan({
      qtl,
      priceRsPerQtl: priceLocal,
      priceAgeDays,
      r10: -0.03,
      r50: 0.06,
      r90: 0.12,
      yearsOfData: 3,
      storageLossPctPerMonth: 0.005,
      warehouseName: "Test Warehouse",
      warehouseDistanceKm: 20,
      warehouseChargeRsPerQtlMonth: 12,
    })
    expect(fartherStore.netRs).toBe(28497) // 29,727 less ₹1,200 transport and ₹30 storage.
  })

  it("sell_local net = 28,900, say = 28,900, high", () => {
    expect(local.netRs).toBe(28900)
    expect(local.sayAmountRs).toBe(28900)
    expect(local.confidence).toBe("high")
    expect(local.spoken).toBe(true)
  })

  it("sell_far_alone net = 31,160, say = 31,200, high", () => {
    expect(farAlone.netRs).toBe(31160)
    expect(farAlone.sayAmountRs).toBe(31200)
    expect(farAlone.confidence).toBe("high")
  })

  it("sell_far_pooled net = 33,015, say = 33,000, high, observed", () => {
    expect(farPooled.netRs).toBe(33015)
    expect(farPooled.sayAmountRs).toBe(33000)
    expect(farPooled.confidence).toBe("high")
    expect(farPooled.poolBasis).toBe("observed")
  })

  it("store_loan P10/P50/P90 = 26,866 / 29,499 / 31,254, low (band 0.148, but default fee unconfirmed)", () => {
    expect(store.netRange.p10).toBe(26866)
    expect(store.netRange.p50).toBe(29499)
    expect(store.netRange.p90).toBe(31254)
    expect(store.sayAmountRs).toBe(29500)
    expect(store.confidence).toBe("low") // no published warehouse fee: proxy rate
    // Same lot at a warehouse whose published fee equals the proxy: same net, medium.
    const confirmed = storeLoan({
      qtl, priceRsPerQtl: priceLocal, priceAgeDays, r10: -0.03, r50: 0.06, r90: 0.12, yearsOfData: 3,
      storageLossPctPerMonth: 0.005, warehouseChargeRsPerQtlMonth: CALC_CONFIG.WAREHOUSE_COST_PER_QTL_MONTH,
    })
    expect(confirmed.netRange.p50).toBe(29499)
    expect(confirmed.confidence).toBe("medium")
    expect(store.loanRs).toBe(22500)
    expect(store.loanEligibleAlone).toBe(false)
    expect(store.poolQtyForLoan).toBe(67)
    expect(store.requiresPool).toBe(true)
  })

  it("ranking: pooled > alone > store P50 > local; spoken = pooled, alone, local", () => {
    const ranked = rankOptions({ local, farAlone, farPooled, storeLoan: store })
    const nets = ranked.spoken.map((o) => o.netRs)
    expect(nets).toEqual([33015, 31160, 28900])
    expect(ranked.spoken.map((o) => o.id)).toEqual([
      "sell_far_pooled",
      "sell_far_alone",
      "sell_local",
    ])
    expect(ranked.poolAvailable).toBe(true)
  })

  it("all options sorted by net; non-spoken (store_loan 4th) marked spoken=false", () => {
    const ranked = rankOptions({ local, farAlone, farPooled, storeLoan: store })
    expect(ranked.all.map((o) => [o.id, o.netRs, o.spoken])).toEqual([
      ["sell_far_pooled", 33015, true],
      ["sell_far_alone", 31160, true],
      ["store_loan", 29499, false],
      ["sell_local", 28900, true],
    ])
    // inputs are not mutated
    expect(store.spoken).toBe(true)
  })

  it("debt note with debt=20000: gap_per_qtl = 274", () => {
    const note = debtNote({
      debt: 20000,
      qtl,
      bestNetRs: 33015,
      bestOptionId: "sell_far_pooled",
      sellLocalNetRs: 28900,
      loanRs: 22500,
    })
    expect(note).not.toBeNull()
    expect(note!.gapPerQtls).toBe(274)
    expect(note!.bestOptionId).toBe("sell_far_pooled")
    expect(note!.loanCoversDebt).toBe(true)
  })
})

describe("Case B — tomato, 20 qtl (golden)", () => {
  // P_local = 1200, P_far = 1500, d = 40 km, poolQty = 50, transit loss 3.25% (NABCONS market-stage).
  const qtl = 20
  const priceLocal = 1200
  const priceFar = 1500
  const distanceKm = 40

  const local = sellLocal({
    qtl,
    mandi: "Kolar",
    priceRsPerQtl: priceLocal,
    priceAgeDays: 1,
  })

  const farAlone = sellFarAlone({
    qtl,
    mandi: "Chintamani",
    priceRsPerQtl: priceFar,
    priceAgeDays: 1,
    distanceKm,
    transitLossPct: CROPS.tomato.transitLossPct,
  })

  const farPooled = sellFarPooled({
    qtl,
    mandi: "Chintamani",
    priceRsPerQtl: priceFar,
    priceAgeDays: 1,
    distanceKm,
    transitLossPct: CROPS.tomato.transitLossPct,
    poolQty: 50,
    poolBasis: "observed",
  })

  it("sell_local net = 23,020", () => {
    expect(local.netRs).toBe(23020)
  })

  it("sell_far_alone net = 26,245", () => {
    expect(farAlone.netRs).toBe(26245)
  })

  it("sell_far_pooled net = 27,565", () => {
    expect(farPooled.netRs).toBe(27565)
  })

  it("store_loan is not returned for non-storable tomato", () => {
    // storeLoan is only called for storable crops; this test documents intent
    expect(CROPS.tomato.storable).toBe(false)
  })
})

describe("confidence", () => {
  it("sale confidence: <=2 high, 3-5 medium, >=6 low", () => {
    expect(saleConfidence(1)).toBe("high")
    expect(saleConfidence(2)).toBe("high")
    expect(saleConfidence(3)).toBe("medium")
    expect(saleConfidence(5)).toBe("medium")
    expect(saleConfidence(6)).toBe("low")
    expect(saleConfidence(7)).toBe("low")
  })

  it("store loan confidence: band <= 0.10 high, <= 0.20 medium, else low", () => {
    expect(
      storeLoanConfidence({ band: 0.05, priceAgeDays: 1, yearsOfData: 3, storageChargeConfirmed: true })
    ).toBe("high")
    expect(
      storeLoanConfidence({ band: 0.15, priceAgeDays: 1, yearsOfData: 3, storageChargeConfirmed: true })
    ).toBe("medium")
    expect(
      storeLoanConfidence({ band: 0.25, priceAgeDays: 1, yearsOfData: 3, storageChargeConfirmed: true })
    ).toBe("low")
    expect(
      storeLoanConfidence({ band: 0.05, priceAgeDays: 1, yearsOfData: 2, storageChargeConfirmed: true })
    ).toBe("low") // < 3 years of data
  })

  it("store loan confidence: unconfirmed warehouse fee is always low (CALC_SPEC §6)", () => {
    expect(
      storeLoanConfidence({ band: 0.05, priceAgeDays: 1, yearsOfData: 5, storageChargeConfirmed: false })
    ).toBe("low")
  })

  it("store loan confidence: price age only gates high (CALC_SPEC §6)", () => {
    expect(
      storeLoanConfidence({ band: 0.05, priceAgeDays: 4, yearsOfData: 3, storageChargeConfirmed: true })
    ).toBe("medium")
    expect(
      storeLoanConfidence({ band: 0.15, priceAgeDays: 6, yearsOfData: 3, storageChargeConfirmed: true })
    ).toBe("medium")
    expect(
      storeLoanConfidence({ band: 0.25, priceAgeDays: 1, yearsOfData: 5, storageChargeConfirmed: true })
    ).toBe("low")
  })

  it("assumed pool caps confidence at medium", () => {
    expect(capPooledConfidence("high", "assumed")).toBe("medium")
    expect(capPooledConfidence("medium", "assumed")).toBe("medium")
    expect(capPooledConfidence("high", "observed")).toBe("high")
  })
})

describe("ranking edge cases", () => {
  it("sell_far_alone is not spoken when worse than sell_local", () => {
    const local = sellLocal({
      qtl: 10,
      mandi: "Kolar",
      priceRsPerQtl: 2000,
      priceAgeDays: 1,
    }) // net = 10*2000 - 0.02*20000 - 500 = 19400

    const farAlone = sellFarAlone({
      qtl: 10,
      mandi: "Far",
      priceRsPerQtl: 1500,
      priceAgeDays: 1,
      distanceKm: 80,
      transitLossPct: 0,
    }) // gross=15000, comm=300, truck=3400, net=11300 < local

    const ranked = rankOptions({ local, farAlone })
    expect(ranked.all.find((o) => o.id === "sell_far_alone")?.spoken).toBe(false)
    expect(ranked.spoken.map((o) => o.id)).toContain("sell_local")
    expect(ranked.spoken.map((o) => o.id)).not.toContain("sell_far_alone")
  })

  it("sell_local is forced into spoken list even when ranked 4th", () => {
    const local = sellLocal({
      qtl: 15,
      mandi: "Kolar",
      priceRsPerQtl: 2000,
      priceAgeDays: 1,
    })
    const farAlone = sellFarAlone({
      qtl: 15,
      mandi: "A",
      priceRsPerQtl: 2300,
      priceAgeDays: 1,
      distanceKm: 10,
      transitLossPct: 0,
    })
    const farPooled = sellFarPooled({
      qtl: 15,
      mandi: "B",
      priceRsPerQtl: 2300,
      priceAgeDays: 1,
      distanceKm: 10,
      transitLossPct: 0,
      poolQty: 50,
      poolBasis: "observed",
    })
    const store = storeLoan({
      qtl: 15,
      priceRsPerQtl: 2000,
      priceAgeDays: 1,
      r10: 0.05,
      r50: 0.1,
      r90: 0.15,
      yearsOfData: 3,
    storageLossPctPerMonth: 0.005,
    })

    const ranked = rankOptions({ local, farAlone, farPooled, storeLoan: store })
    const ids = ranked.spoken.map((o) => o.id)
    expect(ids).toContain("sell_local")
    expect(ranked.spoken.length).toBeLessThanOrEqual(3)
  })
})

describe("debt note edge cases", () => {
  it("returns null when debt is 0", () => {
    expect(
      debtNote({
        debt: 0,
        qtl: 15,
        bestNetRs: 33015,
        bestOptionId: "sell_far_pooled",
        sellLocalNetRs: 28900,
      })
    ).toBeNull()
  })

  it("returns null when gap <= 0", () => {
    expect(
      debtNote({
        debt: 5000,
        qtl: 15,
        bestNetRs: 28900,
        bestOptionId: "sell_local",
        sellLocalNetRs: 28900,
      })
    ).toBeNull()
  })
})

describe("kolkataISOWeek", () => {
  const ist = (d: string) => new Date(`${d}T12:00:00+05:30`)
  it("golden ISO weeks", () => {
    expect(kolkataISOWeek(ist("2026-01-01"))).toBe(1)
    expect(kolkataISOWeek(ist("2026-12-01"))).toBe(49)
    expect(kolkataISOWeek(ist("2027-01-04"))).toBe(1)
    expect(kolkataISOWeek(ist("2025-12-29"))).toBe(1) // Monday of 2026-W01
  })
  it("week 53 (2026 has 53 ISO weeks)", () => {
    expect(kolkataISOWeek(ist("2026-12-31"))).toBe(53)
    expect(kolkataISOWeek(ist("2027-01-03"))).toBe(53)
    // 2026-12-31T20:00Z is 2027-01-01 01:30 IST, still W53
    expect(kolkataISOWeek(new Date("2026-12-31T20:00:00Z"))).toBe(53)
  })
})

describe("multi-truck and non-positive median", () => {
  it("sell_far_alone charges one truck per TRUCK_CAPACITY_QTL", () => {
    // q=120 -> 3 trucks. gross = 120*1000 = 120000, comm 2% = 2400, trucks = 3*(1000+30*40)
    const o = sellFarAlone({
      qtl: 120, mandi: "Far", priceRsPerQtl: 1000, priceAgeDays: 1, distanceKm: 40, transitLossPct: 0,
    })
    expect(o.netRs).toBe(120000 - 2400 - 3 * 2200)
  })

  it("store_loan with P50 net <= 0 is low confidence", () => {
    const o = storeLoan({
      qtl: 1, priceRsPerQtl: 100, priceAgeDays: 0,
      r10: -0.1, r50: 0, r90: 0.1, yearsOfData: 10, storageLossPctPerMonth: 0.005,
    })
    expect(o.netRange.p50).toBeLessThanOrEqual(0)
    expect(o.confidence).toBe("low")
  })
})
