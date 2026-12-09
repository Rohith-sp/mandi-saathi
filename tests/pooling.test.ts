import { describe, it, expect } from "vitest"
import {
  compareRequests,
  groupPools,
  type PoolingMandiPrice,
  type PoolingRequest,
  type PoolingWarehouse,
} from "../lib/pooling/group"
import { nextPoolStatus, requestIdsToReopen } from "../lib/pooling/transition"

function price(
  mandiId: string,
  name: string,
  lat: number,
  lng: number,
  priceRsPerQtl: number,
  cropId = "ragi"
): PoolingMandiPrice {
  return { mandiId, name, cropId, lat, lng, priceRsPerQtl, priceAgeDays: 1 }
}

// Kolar is the local mandi for the test farmers (13.1, 78.1); Chintamani is
// ~33 km straight-line (~43 road km).
const kolar = price("m1", "Kolar", 13.13, 78.13, 2000)
const chintamani = price("m2", "Chintamani", 13.4, 78.07, 2300)
const mandiPrices = [kolar, chintamani]

const warehouses: PoolingWarehouse[] = [
  { id: "w2", name: "Unregistered", lat: 13.1, lng: 78.1, wdraRegistered: false },
  { id: "w1", name: "FPO Warehouse", lat: 13.13, lng: 78.13, wdraRegistered: true },
]

function req(id: string, qty: number, lat = 13.1, lng = 78.1, fpoId: string | null = "f1"): PoolingRequest {
  return { id, fpoId, cropId: "ragi", quantityQtls: qty, lat, lng, saleWeek: "2026-11-30", poolInterest: true }
}

describe("pooling grouping engine", () => {
  it("under-fill → no pool", () => {
    const result = groupPools({ requests: [req("a", 10)], mandiPrices, warehouses })
    expect(result.pools).toEqual([])
    expect(result.unassigned).toEqual(["a"])
  })

  it("20/20/15 nearby → one truck pool of a+b (40), c stays open", () => {
    const result = groupPools({
      requests: [req("c", 15), req("b", 20), req("a", 20)],
      mandiPrices,
      warehouses,
    })
    expect(result.pools).toEqual([
      {
        type: "truck",
        fpoId: "f1",
        cropId: "ragi",
        saleWeek: "2026-11-30",
        memberIds: ["a", "b"],
        totalQtls: 40,
        targetMandiId: "m2",
      },
    ])
    expect(result.unassigned).toEqual(["c"])
  })

  it("truck target = far mandi with highest average pooled net, not highest price", () => {
    // m3: ₹2310 but ~72 road km. Per 20-qtl member in a 40-qtl pool:
    // m2 net ≈ 46000 - 920 - 1151 = 43929; m3 net ≈ 46200 - 924 - 1584 = 43692.
    const m3 = price("m3", "Far", 13.6, 78.1, 2310)
    const result = groupPools({
      requests: [req("a", 20), req("b", 20)],
      mandiPrices: [kolar, chintamani, m3],
      warehouses,
    })
    expect(result.pools[0].targetMandiId).toBe("m2")

    // A higher price at m3 flips the choice.
    const m3High = price("m3", "Far", 13.6, 78.1, 2400)
    const flipped = groupPools({
      requests: [req("a", 20), req("b", 20)],
      mandiPrices: [kolar, chintamani, m3High],
      warehouses,
    })
    expect(flipped.pools[0].targetMandiId).toBe("m3")
  })

  it("mandis beyond FAR_MANDI_MAX_KM are never targets; local mandi is not the far target", () => {
    const tooFar = price("m9", "TooFar", 14.0, 78.1, 5000) // ~100 km straight line
    const result = groupPools({
      requests: [req("a", 25), req("b", 25)],
      mandiPrices: [kolar, tooFar],
      warehouses,
    })
    expect(result.pools).toHaveLength(1)
    expect(result.pools[0].memberIds).toEqual(["a", "b"])
    expect(result.pools[0].targetMandiId).toBeUndefined()
  })

  it("far farmer excluded", () => {
    const result = groupPools({
      requests: [req("a", 25), req("b", 25), req("far", 25, 15.5, 80.0)],
      mandiPrices,
      warehouses,
    })
    expect(result.pools.map((p) => p.memberIds)).toEqual([["a", "b"]])
    expect(result.unassigned).toEqual(["far"])
  })

  it("storable small group with enough value → warehouse pool at WDRA warehouse", () => {
    // 28 qtl < 30 (truck min fill); 28 × 5000 × 0.75 = 105,000 ≥ 100,000
    const result = groupPools({
      requests: [req("a", 15), req("b", 13)],
      mandiPrices: [price("m1", "Kolar", 13.13, 78.13, 5000)],
      warehouses,
    })
    expect(result.pools).toEqual([
      {
        type: "warehouse",
        fpoId: "f1",
        cropId: "ragi",
        saleWeek: "2026-11-30",
        memberIds: ["a", "b"],
        totalQtls: 28,
        targetWarehouseId: "w1",
      },
    ])
  })

  it("storable small group below loan minimum → no pool", () => {
    const result = groupPools({
      requests: [req("a", 15), req("b", 10)],
      mandiPrices: [price("m1", "Kolar", 13.13, 78.13, 5000)],
      warehouses,
    })
    // 25 × 5000 × 0.75 = 93,750 < 100,000
    expect(result.pools).toEqual([])
    expect(result.unassigned).toEqual(["a", "b"])
  })

  it("leaves eligible requests open without a reachable registered warehouse", () => {
    const result = groupPools({
      requests: [req("a", 15), req("b", 13)],
      mandiPrices: [price("m1", "Kolar", 13.13, 78.13, 5000)],
      warehouses: [warehouses[0], { ...warehouses[1], lat: 17.18, lng: 77.28 }],
    })
    expect(result.pools).toEqual([])
    expect(result.unassigned).toEqual(["a", "b"])
  })

  it("non-storable crop (tomato) never gets warehouse pool", () => {
    const tomatoPrices = [
      price("m1", "Kolar", 13.13, 78.13, 9000, "tomato"),
      price("m2", "Chintamani", 13.4, 78.07, 9500, "tomato"),
    ]
    const small = groupPools({
      requests: [{ ...req("a", 15), cropId: "tomato" }, { ...req("b", 13), cropId: "tomato" }],
      mandiPrices: tomatoPrices,
      warehouses,
    })
    expect(small.pools).toEqual([])

    const big = groupPools({
      requests: [{ ...req("a", 25), cropId: "tomato" }, { ...req("b", 25), cropId: "tomato" }],
      mandiPrices: tomatoPrices,
      warehouses,
    })
    expect(big.pools.map((p) => [p.type, p.memberIds])).toEqual([["truck", ["a", "b"]]])
  })

  it("pool_interest=false requests are excluded", () => {
    const result = groupPools({
      requests: [req("a", 30), { ...req("b", 30), poolInterest: false }],
      mandiPrices,
      warehouses,
    })
    expect(result.pools.map((p) => p.memberIds)).toEqual([["a"]])
    expect(result.unassigned).toEqual([])
  })

  it("requests from different FPOs are never pooled together", () => {
    const split = groupPools({
      requests: [req("a", 20, 13.1, 78.1, "f1"), req("b", 20, 13.1, 78.1, "f2")],
      mandiPrices,
      warehouses,
    })
    expect(split.pools).toEqual([])
    expect(split.unassigned.sort()).toEqual(["a", "b"])

    const same = groupPools({
      requests: [req("a", 20, 13.1, 78.1, "f2"), req("b", 20, 13.1, 78.1, "f2")],
      mandiPrices,
      warehouses,
    })
    expect(same.pools.map((p) => [p.fpoId, p.memberIds])).toEqual([["f2", ["a", "b"]]])
  })

  it("ties break by id: same result for any input order", () => {
    const ids = ["y", "c", "x"]
    const orders = [ids, [...ids].reverse(), ["x", "y", "c"]]
    const results = orders.map((o) =>
      groupPools({ requests: o.map((id) => req(id, 25)), mandiPrices, warehouses })
    )
    for (const r of results) {
      expect(r.pools.map((p) => p.memberIds)).toEqual([["c", "x"]])
      expect(r.unassigned).toEqual(["y"])
    }
  })

  it("compareRequests sorts quantity desc, then id asc", () => {
    const sorted = [req("b", 10), req("c", 20), req("a", 10)].sort(compareRequests)
    expect(sorted.map((r) => r.id)).toEqual(["c", "a", "b"])
  })

  it("grouping is deterministic and does not mutate inputs", () => {
    const requests = [req("a", 20), req("b", 20), req("c", 15)]
    const original = JSON.stringify(requests)
    const r1 = groupPools({ requests, mandiPrices, warehouses })
    const r2 = groupPools({ requests, mandiPrices, warehouses })
    expect(r1).toEqual(r2)
    expect(JSON.stringify(requests)).toBe(original)
  })
})

describe("pool confirmation transitions", () => {
  it("stays put while any member is pending", () => {
    expect(nextPoolStatus(["yes", "pending"])).toBeNull()
    expect(nextPoolStatus(["pending"])).toBeNull()
  })

  it("confirmed when no one pending and at least one yes", () => {
    expect(nextPoolStatus(["yes", "no", "no_answer"])).toBe("confirmed")
  })

  it("cancelled when no one pending and no yes", () => {
    expect(nextPoolStatus(["no", "no_answer"])).toBe("cancelled")
    expect(nextPoolStatus(["no_answer"])).toBe("cancelled")
  })

  it("cancelled pool reopens every member request", () => {
    expect(
      requestIdsToReopen({
        poolStatus: "cancelled",
        answeringRequestId: "r2",
        answer: "no_answer",
        memberRequestIds: ["r1", "r2"],
      })
    ).toEqual(["r1", "r2"])
  })

  it("a member who says no reopens only their request", () => {
    expect(
      requestIdsToReopen({ poolStatus: null, answeringRequestId: "r2", answer: "no", memberRequestIds: ["r1", "r2"] })
    ).toEqual(["r2"])
    expect(
      requestIdsToReopen({ poolStatus: "confirmed", answeringRequestId: "r2", answer: "no", memberRequestIds: ["r1", "r2"] })
    ).toEqual(["r2"])
  })

  it("yes / no_answer on an open or confirmed pool reopens nothing", () => {
    expect(
      requestIdsToReopen({ poolStatus: "confirmed", answeringRequestId: "r1", answer: "yes", memberRequestIds: ["r1"] })
    ).toEqual([])
    expect(
      requestIdsToReopen({ poolStatus: null, answeringRequestId: "r1", answer: "no_answer", memberRequestIds: ["r1", "r2"] })
    ).toEqual([])
  })
})
