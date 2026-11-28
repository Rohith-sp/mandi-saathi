import { describe, expect, it } from "vitest"
import {
  buildQuery,
  classifyPrecision,
  decideStatus,
  pickBest,
  scoreCandidate,
  type GeocodeCandidate,
  type MarketInput,
  type OlaGeocodeResult,
} from "../scripts/geocode-mandis"

const kolar: MarketInput = { market: "Kolar", district: "Kolar", state: "Karnataka" }

const townResult: OlaGeocodeResult = {
  formatted_address: "Kolar, Kolar District, Karnataka, India",
  name: "Kolar",
  layer: ["locality"],
  place_id: "ola-platform:1",
  geometry: { location: { lat: 13.1362, lng: 78.1335 }, location_type: "approximate" },
  address_components: [
    { types: ["administrative_area_level_1"], long_name: "Karnataka" },
    { types: ["administrative_area_level_2"], long_name: "Kolar District" },
    { types: ["locality"], long_name: "Kolar" },
  ],
}

const wrongDistrictResult: OlaGeocodeResult = {
  formatted_address: "Kolar, Bengaluru Urban, Karnataka, India",
  name: "Kolar",
  layer: ["locality"],
  geometry: { location: { lat: 12.97, lng: 77.59 } },
  address_components: [
    { types: ["administrative_area_level_1"], long_name: "Karnataka" },
    { types: ["administrative_area_level_2"], long_name: "Bengaluru Urban" },
  ],
}

const yardResult: OlaGeocodeResult = {
  formatted_address: "APMC Market Yard, Kolar, Kolar District, Karnataka, India",
  name: "APMC Market Yard",
  layer: ["poi"],
  place_id: "ola-platform:2",
  geometry: { location: { lat: 13.1401, lng: 78.1422 } },
  address_components: [{ types: ["administrative_area_level_2"], long_name: "Kolar District" }],
}

const candidate = (over: Partial<GeocodeCandidate>): GeocodeCandidate => ({
  formatted_address: "",
  lat: 0,
  lng: 0,
  precision: "town",
  layer: [],
  place_id: "",
  score: 0.9,
  reasons: [],
  ...over,
})

const coarseThreshold = 0.75

describe("scoreCandidate", () => {
  it("accepts a town-centroid result in the right district", () => {
    const { score, reasons } = scoreCandidate(townResult, kolar)
    expect(score).toBeGreaterThanOrEqual(coarseThreshold)
    expect(reasons).toContain("district_match+0.35")
  })

  it("rejects a same-name town in a different district", () => {
    const { score } = scoreCandidate(wrongDistrictResult, kolar)
    expect(score).toBeLessThan(0.45)
  })

  it("scores a market-yard POI above the town centroid", () => {
    const yard = scoreCandidate(yardResult, kolar).score
    const town = scoreCandidate(townResult, kolar).score
    expect(yard).toBeGreaterThan(town)
  })

  it("does not let the words 'APMC Market Yard' alone match any town", () => {
    const generic: MarketInput = {
      market: "APMC Market Yard",
      district: "Kolar",
      state: "Karnataka",
    }
    const unrelated: OlaGeocodeResult = {
      formatted_address: "Hassan, Hassan District, Karnataka, India",
      name: "Hassan",
      layer: ["locality"],
      geometry: { location: { lat: 13.0, lng: 76.1 } },
      address_components: [
        { types: ["administrative_area_level_1"], long_name: "Karnataka" },
        { types: ["administrative_area_level_2"], long_name: "Hassan District" },
      ],
    }
    // District mismatch outweighs the stopword-only "name" overlap.
    expect(scoreCandidate(unrelated, generic).score).toBeLessThan(0.45)
  })
})

describe("classifyPrecision", () => {
  it("maps layers to precision", () => {
    expect(classifyPrecision(["poi"])).toBe("yard")
    expect(classifyPrecision(["sublocality"])).toBe("area")
    expect(classifyPrecision(["locality"])).toBe("town")
    expect(classifyPrecision(["state"])).toBe("district")
    expect(classifyPrecision(undefined)).toBe("district")
  })
})

describe("pickBest", () => {
  it("prefers the market yard over the town centroid", () => {
    const { best, all } = pickBest([townResult, yardResult], kolar)
    expect(best?.precision).toBe("yard")
    expect(all).toHaveLength(2)
  })

  it("returns null when no result has coordinates", () => {
    const { best } = pickBest([{ formatted_address: "Kolar" }], kolar)
    expect(best).toBeNull()
  })
})

describe("decideStatus", () => {
  it("never accepts a district-level centroid as ok", () => {
    expect(decideStatus(candidate({ precision: "district", score: 0.99 }), 0.75)).toBe("review")
  })

  it("accepts a confident town centroid, flagged by precision", () => {
    expect(decideStatus(candidate({ precision: "town", score: 0.85 }), 0.75)).toBe("ok")
  })

  it("reports unmatched when nothing was returned", () => {
    expect(decideStatus(null, 0.75)).toBe("unmatched")
  })
})

describe("buildQuery", () => {
  it("adds district, state and country so small-town names stay anchored", () => {
    expect(buildQuery(kolar)).toBe("Kolar, Kolar, Karnataka, India")
  })

  it("skips empty parts", () => {
    expect(buildQuery({ market: "Mulbagal", district: "Kolar", state: "" })).toBe(
      "Mulbagal, Kolar, India"
    )
  })
})
