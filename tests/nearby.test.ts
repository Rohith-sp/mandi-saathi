import { describe, expect, it } from "vitest"
import { foldMarkets, minRoadKm } from "../lib/ingest/nearby"

describe("foldMarkets", () => {
  it("folds rows per market, merges crops, skips Uzhavar Sandhai", () => {
    const out = foldMarkets([
      { state: "Karnataka", district: "Kolar", market: "Kolar", crop: "tomato" },
      { state: "Karnataka", district: "Kolar", market: "Kolar", crop: "tomato" },
      { state: "Karnataka", district: "Kolar", market: "kolar", crop: "mango" },
      { state: "Tamil Nadu", district: "Hosur", market: "Hosur Uzhavar Sandhai", crop: "tomato" },
    ])
    expect(out).toHaveLength(1)
    expect(out[0].crops.sort()).toEqual(["mango", "tomato"])
    expect(out[0].days).toBe(3)
  })
})

describe("minRoadKm", () => {
  it("uses the nearest village times the road factor", () => {
    const d = minRoadKm({ lat: 13, lng: 78 }, [{ lat: 13, lng: 78 }, { lat: 14, lng: 78 }], 1.3)
    expect(d).toBeCloseTo(0, 5)
    const far = minRoadKm({ lat: 13, lng: 78 }, [{ lat: 14, lng: 78 }], 1.3)
    expect(far).toBeGreaterThan(140)
    expect(far).toBeLessThan(150)
  })
})
