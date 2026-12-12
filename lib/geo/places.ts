/**
 * Pure geometry + name-matching helpers for building reference data
 * (villages and mandi coordinates) from open boundary files.
 * No I/O. Used by scripts/places.ts; tested in tests/places.test.ts.
 *
 * Coordinates are [lng, lat] (GeoJSON order) unless a field says lat/lng.
 */

export type Ring = [number, number][]
export type PolygonCoords = Ring[] // outer ring first, then holes
export type Geometry =
  | { type: "Polygon"; coordinates: PolygonCoords }
  | { type: "MultiPolygon"; coordinates: PolygonCoords[] }

export interface LatLng {
  lat: number
  lng: number
}

// ---------------------------------------------------------------------------
// Geometry
// ---------------------------------------------------------------------------

function polygons(g: Geometry): PolygonCoords[] {
  return g.type === "Polygon" ? [g.coordinates] : g.coordinates
}

function ringContains(ring: Ring, lng: number, lat: number): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) {
      inside = !inside
    }
  }
  return inside
}

/** Point-in-polygon (ray casting), holes respected. */
export function geometryContains(g: Geometry, p: LatLng): boolean {
  return polygons(g).some(
    ([outer, ...holes]) =>
      ringContains(outer, p.lng, p.lat) && !holes.some((h) => ringContains(h, p.lng, p.lat))
  )
}

/** Area-weighted centroid of the largest polygon's outer ring. */
export function centroid(g: Geometry): LatLng | null {
  let best: { area: number; c: LatLng } | null = null
  for (const [outer] of polygons(g)) {
    if (!outer || outer.length < 3) continue
    let a = 0
    let cx = 0
    let cy = 0
    for (let i = 0, j = outer.length - 1; i < outer.length; j = i++) {
      const [x0, y0] = outer[j]
      const [x1, y1] = outer[i]
      const cross = x0 * y1 - x1 * y0
      a += cross
      cx += (x0 + x1) * cross
      cy += (y0 + y1) * cross
    }
    if (a === 0) continue
    const area = Math.abs(a / 2)
    const c = { lng: cx / (3 * a), lat: cy / (3 * a) }
    if (!best || area > best.area) best = { area, c }
  }
  return best?.c ?? null
}

export function haversineKm(a: LatLng, b: LatLng): number {
  const R = 6371
  const rad = (x: number) => (x * Math.PI) / 180
  const dLat = rad(b.lat - a.lat)
  const dLng = rad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

// ---------------------------------------------------------------------------
// Names
// ---------------------------------------------------------------------------

/** Words that appear in market names but say nothing about the place. */
const MARKET_NOISE = new Set([
  "apmc", "a", "p", "m", "c", "market", "yard", "mandi", "sub", "main", "new", "old",
  "rmc", "tapmcs", "vegetable", "veg", "fruit", "fruits", "and", "f", "v", "office",
])

export function normalizeName(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/\(.*?\)/g, " ") // "Kolar(Uttar)" -> "kolar"
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter((t) => t && !MARKET_NOISE.has(t))
    .join(" ")
    .trim()
}

/**
 * Consonant skeleton: absorbs Kannada romanisation variants
 * (Hubli/Hubballi, Bangarpet/Bangarapet, Tumkur/Tumakuru).
 */
export function skeleton(s: string): string {
  // Aspirates (dh/th/bh/kh) and sh/s (Shrinivaspura/Srinivaspur) vary anywhere, including the first letter.
  const n = normalizeName(s).replace(/ /g, "").replace(/([bcdgjkpst])h/g, "$1")
  if (!n) return ""
  // w/y glides and vowels vary freely in romanised Kannada; the first letter stays.
  const body = n
    .slice(1)
    .replace(/[aeiouwy]/g, "")
    .replace(/(.)\1+/g, "$1")
  return (n[0] + body).replace(/(.)\1+/g, "$1")
}

function bigrams(s: string): Map<string, number> {
  const m = new Map<string, number>()
  const t = ` ${s} `
  for (let i = 0; i < t.length - 1; i++) {
    const g = t.slice(i, i + 2)
    m.set(g, (m.get(g) ?? 0) + 1)
  }
  return m
}

/** Dice coefficient on character bigrams of normalised names, 0..1. */
export function nameSimilarity(a: string, b: string): number {
  const na = normalizeName(a)
  const nb = normalizeName(b)
  if (!na || !nb) return 0
  if (na === nb) return 1
  const A = bigrams(na)
  const B = bigrams(nb)
  let overlap = 0
  let total = 0
  for (const [g, n] of A) {
    overlap += Math.min(n, B.get(g) ?? 0)
    total += n
  }
  for (const n of B.values()) total += n
  return (2 * overlap) / total
}

/** Best of bigram similarity and skeleton equality (skeleton match counts as 0.9). */
export function placeScore(a: string, b: string): number {
  const dice = nameSimilarity(a, b)
  const sa = skeleton(a)
  return sa.length >= 3 && sa === skeleton(b) ? Math.max(dice, 0.9) : dice
}

/**
 * Same taluk name? Taluk names are short, so bigram similarity alone is too
 * loose (Malur/Alur 0.73). Accept the same normalised name, the same
 * consonant skeleton (Mulbagal/Mulbagilu, Srinivaspur/Srinivasapura), or a
 * very close spelling.
 */
export function sameTalukName(a: string, b: string): boolean {
  const na = normalizeName(a)
  const nb = normalizeName(b)
  if (!na || !nb) return false
  if (na === nb) return true
  const sa = skeleton(a)
  if (sa.length >= 3 && sa === skeleton(b)) return true
  return nameSimilarity(a, b) >= 0.85
}

// ---------------------------------------------------------------------------
// Districts
// ---------------------------------------------------------------------------

/**
 * Old/new spellings of Karnataka districts -> the Census 2011 name used in the
 * boundary files. Vijayanagara (2021) lies inside 2011 Ballari; Bengaluru
 * South is the renamed Ramanagara.
 */
const DISTRICT_ALIASES: Record<string, string> = {
  bagalkot: "Bagalkote",
  belgaum: "Belagavi",
  bellary: "Ballari",
  vijayanagara: "Ballari",
  vijayanagar: "Ballari",
  bijapur: "Vijayapura",
  gulbarga: "Kalaburagi",
  kalburgi: "Kalaburagi",
  mysore: "Mysuru",
  shimoga: "Shivamogga",
  tumkur: "Tumakuru",
  chikmagalur: "Chikkamagaluru",
  chamrajnagar: "Chamarajanagara",
  chamarajanagar: "Chamarajanagara",
  davangere: "Davanagere",
  karwar: "Uttara Kannada",
  "uttar kannad": "Uttara Kannada",
  mangalore: "Dakshina Kannada",
  madikeri: "Kodagu",
  "bengaluru south": "Ramanagara",
  ramanagar: "Ramanagara",
  "bangalore rural": "Bengaluru Rural",
  "bengaluru urban": "Bangalore",
  bengaluru: "Bangalore",
  "bangalore urban": "Bangalore",
  yadgiri: "Yadgir",
  chikkaballapur: "Chikkaballapura",
  hasan: "Hassan",
}

/** Map any district spelling to one of `known` (Census 2011 names), or null. */
export function resolveDistrict(input: string, known: string[]): string | null {
  const key = input.toLowerCase().replace(/\(.*?\)/g, " ").replace(/[^a-z ]+/g, " ").replace(/\s+/g, " ").trim()
  const alias = DISTRICT_ALIASES[key]
  if (alias && known.includes(alias)) return alias
  const exact = known.find((k) => k.toLowerCase() === key)
  if (exact) return exact
  let best: { k: string; s: number } | null = null
  for (const k of known) {
    const s = placeScore(key, k)
    if (!best || s > best.s) best = { k, s }
  }
  return best && best.s >= 0.75 ? best.k : null
}

// ---------------------------------------------------------------------------
// Market matching
// ---------------------------------------------------------------------------

export interface TownPoint extends LatLng {
  name: string
  district: string // Census 2011 district
  kind: "district_hq" | "taluk_hq" | "village"
}

export interface YardPoint extends LatLng {
  name: string
  osmId: string
}

export type Precision = "yard" | "town"
export type Status = "ok" | "review" | "unmatched"

export interface MarketMatch {
  status: Status
  precision: Precision | null
  lat: number | null
  lng: number | null
  matchedName: string | null
  source: string | null
  score: number
  notes: string[]
}

export const MATCH = {
  TOWN_OK_SCORE: 0.85, // taluk/district HQ name match accepted without review
  TOWN_MIN_SCORE: 0.7, // below this, no offline match
  TIE_GAP: 0.05, // two candidates closer than this -> review
  YARD_SNAP_KM: 6, // an OSM APMC yard this close to the matched town replaces the town point
} as const

/**
 * Match one market (data.gov.in "market" + district) to a point.
 * Towns are taluk/district HQs (and optionally villages) inside the district;
 * a nearby OpenStreetMap APMC yard upgrades precision from town to yard.
 */
export function matchMarket(input: {
  market: string
  district: string | null // Census 2011 district, already resolved
  districtGeometry: Geometry | null
  towns: TownPoint[]
  yards: YardPoint[]
}): MarketMatch {
  const { market, district, districtGeometry, towns, yards } = input
  const notes: string[] = []
  if (!district) {
    return { status: "unmatched", precision: null, lat: null, lng: null, matchedName: null, source: null, score: 0, notes: ["district not recognised"] }
  }

  const scored = towns
    .filter((t) => t.district === district)
    .map((t) => ({ t, s: placeScore(market, t.name) + (t.kind === "village" ? -0.05 : 0) }))
    .filter((x) => x.s >= MATCH.TOWN_MIN_SCORE)
    .sort((a, b) => b.s - a.s)

  if (scored.length === 0) {
    return { status: "unmatched", precision: null, lat: null, lng: null, matchedName: null, source: null, score: 0, notes: ["no town with a similar name in the district"] }
  }

  const [best, second] = scored
  let status: Status = best.s >= MATCH.TOWN_OK_SCORE && best.t.kind !== "village" ? "ok" : "review"
  if (best.t.kind === "village") notes.push("matched a village, not a taluk/district HQ")
  if (second && best.s - second.s < MATCH.TIE_GAP && haversineKm(best.t, second.t) > MATCH.YARD_SNAP_KM) {
    status = "review"
    notes.push(`tie with ${second.t.name} (${second.t.kind})`)
  }

  const yard = yards
    .filter((y) => !districtGeometry || geometryContains(districtGeometry, y))
    .map((y) => ({ y, d: haversineKm(best.t, y) }))
    .filter((x) => x.d <= MATCH.YARD_SNAP_KM)
    .sort((a, b) => a.d - b.d)[0]

  if (yard) {
    notes.push(`snapped to OSM yard ${yard.y.osmId} (${yard.d.toFixed(1)} km from town point)`)
    return {
      status,
      precision: "yard",
      lat: yard.y.lat,
      lng: yard.y.lng,
      matchedName: `${yard.y.name} near ${best.t.name}`,
      source: `osm:${yard.y.osmId}`,
      score: best.s,
      notes,
    }
  }

  notes.push(`${best.t.kind} centroid, not the yard gate`)
  return {
    status,
    precision: "town",
    lat: best.t.lat,
    lng: best.t.lng,
    matchedName: best.t.name,
    source: `census2011:${best.t.kind}`,
    score: best.s,
    notes,
  }
}
