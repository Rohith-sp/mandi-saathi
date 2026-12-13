import { describe, expect, it } from "vitest"
import { addDaysIso, districtPoints, parseOpenMeteo, trailingRainMm } from "../lib/ingest/weather"

describe("parseOpenMeteo", () => {
  it("maps daily arrays and nulls non-numbers", () => {
    const out = parseOpenMeteo({
      daily: { time: ["2026-01-01", "2026-01-02"], precipitation_sum: [1.5, null], temperature_2m_max: [30, 31], temperature_2m_min: [18, null] },
    })
    expect(out).toEqual([
      { date: "2026-01-01", rainMm: 1.5, tmaxC: 30, tminC: 18 },
      { date: "2026-01-02", rainMm: null, tmaxC: 31, tminC: null },
    ])
  })
  it("throws on malformed body", () => {
    expect(() => parseOpenMeteo({})).toThrow("open_meteo_bad_body")
  })
})

describe("districtPoints", () => {
  it("averages mandi coordinates per district and skips unlocated mandis", () => {
    const pts = districtPoints([
      { district: "Kolar", lat: 13, lng: 78, },
      { district: "Kolar", lat: 14, lng: 79 },
      { district: "Kolar", lat: null, lng: null },
      { district: "Nowhere", lat: null, lng: null },
    ])
    expect(pts).toEqual([{ district: "Kolar", lat: 13.5, lng: 78.5 }])
  })
})

describe("trailingRainMm", () => {
  it("adds days crossing a month boundary", () => {
    expect(addDaysIso("2026-03-01", -1)).toBe("2026-02-28")
    const m = new Map<string, number>()
    for (let i = 0; i < 14; i++) m.set(addDaysIso("2026-03-10", -i), 2)
    expect(trailingRainMm(m, "2026-03-10", 14)).toBe(28)
  })
  it("returns null when too few days are known", () => {
    expect(trailingRainMm(new Map([["2026-03-10", 5]]), "2026-03-10", 14)).toBeNull()
  })
})
