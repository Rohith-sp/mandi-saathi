import { describe, it, expect } from "vitest"
import {
  centroid,
  geometryContains,
  matchMarket,
  placeScore,
  resolveDistrict,
  skeleton,
  type Geometry,
  type TownPoint,
} from "../lib/geo/places"

const square: Geometry = {
  type: "Polygon",
  coordinates: [[[78, 13], [78.4, 13], [78.4, 13.4], [78, 13.4], [78, 13]]],
}

describe("geometry", () => {
  it("finds the centroid of a square", () => {
    const c = centroid(square)!
    expect(c.lat).toBeCloseTo(13.2, 6)
    expect(c.lng).toBeCloseTo(78.2, 6)
  })
  it("point in polygon", () => {
    expect(geometryContains(square, { lat: 13.1, lng: 78.1 })).toBe(true)
    expect(geometryContains(square, { lat: 12.9, lng: 78.1 })).toBe(false)
  })
})

describe("names", () => {
  it("absorbs Kannada romanisation variants", () => {
    expect(skeleton("Hubli")).toBe(skeleton("Hubballi"))
    expect(skeleton("Bangarpet")).toBe(skeleton("Bangarapet"))
    expect(skeleton("Gowribidanoor")).toBe(skeleton("Gauribidanur"))
    expect(placeScore("Hubli (Amaragol)", "Hubli")).toBe(1)
    expect(placeScore("Kolar", "Mandya")).toBeLessThan(0.5)
  })
  it("resolves old and new district spellings to Census 2011 names", () => {
    const known = ["Ballari", "Ramanagara", "Kalaburagi", "Chikkaballapura", "Mysuru", "Kolar"]
    expect(resolveDistrict("Vijayanagara", known)).toBe("Ballari")
    expect(resolveDistrict("Bengaluru South", known)).toBe("Ramanagara")
    expect(resolveDistrict("Kalburgi", known)).toBe("Kalaburagi")
    expect(resolveDistrict("Chikkaballapur", known)).toBe("Chikkaballapura")
    expect(resolveDistrict("KOLAR", known)).toBe("Kolar")
    expect(resolveDistrict("Atlantis", known)).toBeNull()
  })
})

describe("matchMarket", () => {
  const towns: TownPoint[] = [
    { name: "Mulbagal", district: "Kolar", kind: "taluk_hq", lat: 13.165, lng: 78.392 },
    { name: "Kolar", district: "Kolar", kind: "district_hq", lat: 13.137, lng: 78.135 },
    { name: "Mulbagal", district: "Tumakuru", kind: "village", lat: 13.3, lng: 77.1 },
  ]
  it("matches a taluk HQ in the right district", () => {
    const m = matchMarket({ market: "Mulbagal", district: "Kolar", districtGeometry: null, towns, yards: [] })
    expect(m).toMatchObject({ status: "ok", precision: "town", lat: 13.165, lng: 78.392 })
  })
  it("snaps to a nearby OSM yard", () => {
    const yards = [{ name: "APMC Yard", osmId: "way/1", lat: 13.17, lng: 78.4 }]
    const m = matchMarket({ market: "Mulbagal", district: "Kolar", districtGeometry: null, towns, yards })
    expect(m).toMatchObject({ precision: "yard", lat: 13.17, lng: 78.4, source: "osm:way/1" })
  })
  it("ignores a yard more than the snap distance away", () => {
    const yards = [{ name: "APMC Yard", osmId: "way/2", lat: 13.4, lng: 78.6 }]
    expect(matchMarket({ market: "Mulbagal", district: "Kolar", districtGeometry: null, towns, yards }).precision).toBe("town")
  })
  it("never matches across districts and reports unknown names", () => {
    expect(matchMarket({ market: "Mulbagal", district: "Mysuru", districtGeometry: null, towns, yards: [] }).status).toBe("unmatched")
    expect(matchMarket({ market: "Xyz", district: "Kolar", districtGeometry: null, towns, yards: [] }).status).toBe("unmatched")
    expect(matchMarket({ market: "Kolar", district: null, districtGeometry: null, towns, yards: [] }).status).toBe("unmatched")
  })
  it("sends village-only matches to review", () => {
    const m = matchMarket({ market: "Mulbagal", district: "Tumakuru", districtGeometry: null, towns, yards: [] })
    expect(m.status).toBe("review")
  })
})

describe("sameTalukName", () => {
  it("accepts spelling variants of one taluk and rejects near neighbours", async () => {
    const { sameTalukName } = await import("../lib/geo/places")
    expect(sameTalukName("Mulbagilu", "Mulbagal")).toBe(true)
    expect(sameTalukName("Srinivaspur", "Srinivasapura")).toBe(true)
    expect(sameTalukName("Shrinivaspura", "Srinivaspur")).toBe(true)
    expect(sameTalukName("Maaloor", "Malur")).toBe(true)
    expect(sameTalukName("Malur", "Alur")).toBe(false)
    expect(sameTalukName("Malur", "Maddur")).toBe(false)
  })
})
