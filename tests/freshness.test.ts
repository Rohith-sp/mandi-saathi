import { describe, expect, it } from "vitest"
import { ageInDays, cropFreshness } from "../lib/analytics/freshness"

describe("cropFreshness", () => {
  it("reports age in whole days", () => {
    expect(ageInDays("2026-12-15", "2026-12-18")).toBe(3)
    expect(cropFreshness("2026-12-18", "2026-12-18")).toEqual({ latest_price_date: "2026-12-18", age_days: 0 })
  })
  it("is null for a crop with no prices, so a stale or empty crop is visible", () => {
    expect(cropFreshness(null, "2026-12-18")).toEqual({ latest_price_date: null, age_days: null })
  })
})
