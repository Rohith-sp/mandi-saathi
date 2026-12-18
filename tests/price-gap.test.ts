import { describe, expect, it } from "vitest"
import { parsePoint, summarizeGaps, type DayGap } from "../scripts/price-gap"

describe("summarizeGaps", () => {
  const day = (date: string, localNet: number, bestFarNet: number, bestFarMandi = "Far"): DayGap => ({
    date, localNet, bestFarNet, bestFarMandi,
  })

  it("counts days where the far mandi nets more and over the threshold", () => {
    const s = summarizeGaps(
      [day("2026-01-01", 1000, 1500, "A"), day("2026-01-02", 1000, 900, "B"), day("2026-01-03", 1000, 6000, "A"), day("2026-01-04", 1000, 1000)],
      1000
    )
    expect(s.days).toBe(4)
    expect(s.farBetterPct).toBe(50) // 2 of 4 strictly better
    expect(s.gainOver.pct).toBe(25) // only the +5000 day beats 1000
    expect(s.medianGainRs).toBe(250) // gains 500, -100, 5000, 0 → median (0+500)/2
    expect(s.mostOftenBest).toBe("A")
  })

  it("handles no days", () => {
    expect(summarizeGaps([], 100)).toEqual({ days: 0, farBetterPct: 0, gainOver: { thresholdRs: 100, pct: 0 }, medianGainRs: 0, mostOftenBest: null })
  })
})

describe("parsePoint", () => {
  it("reads PostGIS hex EWKB with SRID", () => {
    // SRID=4326;POINT(78.1 13.1), little-endian
    const buf = Buffer.alloc(25)
    buf.writeUInt8(1, 0)
    buf.writeUInt32LE(0x20000001, 1)
    buf.writeUInt32LE(4326, 5)
    buf.writeDoubleLE(78.1, 9)
    buf.writeDoubleLE(13.1, 17)
    expect(parsePoint(buf.toString("hex"))).toEqual({ lat: 13.1, lng: 78.1 })
  })

  it("reads GeoJSON and rejects junk", () => {
    expect(parsePoint({ type: "Point", coordinates: [78, 13] })).toEqual({ lat: 13, lng: 78 })
    expect(parsePoint(null)).toBeNull()
    expect(parsePoint("abc")).toBeNull()
  })
})
