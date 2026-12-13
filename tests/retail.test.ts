import { describe, expect, it } from "vitest"
import { farmerSharePct, retailRowSchema } from "../lib/ingest/retail"

const ok = { store: "Store A", crop_id: "tomato", price_rs_per_kg: "40", price_date: "2026-12-01", source_url: "https://example.com/p" }

describe("retailRowSchema", () => {
  it("coerces string prices", () => {
    expect(retailRowSchema.parse(ok).price_rs_per_kg).toBe(40)
  })
  it("rejects missing or non-http source", () => {
    expect(retailRowSchema.safeParse({ ...ok, source_url: "ftp://x.com" }).success).toBe(false)
    expect(retailRowSchema.safeParse({ ...ok, source_url: "" }).success).toBe(false)
  })
  it("rejects non-positive price and bad date", () => {
    expect(retailRowSchema.safeParse({ ...ok, price_rs_per_kg: 0 }).success).toBe(false)
    expect(retailRowSchema.safeParse({ ...ok, price_date: "01/12/2026" }).success).toBe(false)
  })
})

describe("farmerSharePct", () => {
  it("converts Rs/qtl to Rs/kg", () => {
    expect(farmerSharePct(2000, 40)).toBeCloseTo(50)
  })
  it("returns null on bad inputs", () => {
    expect(farmerSharePct(0, 40)).toBeNull()
    expect(farmerSharePct(2000, 0)).toBeNull()
  })
})
