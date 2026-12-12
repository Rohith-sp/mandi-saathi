import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname } from "node:path"
import { z } from "zod"
import { CALC_CONFIG } from "../lib/calc/config"
import { DATA_GOV_HISTORY_RESOURCE_ID } from "../lib/ingest/source"
import {
  centroid,
  geometryContains,
  haversineKm,
  normalizeName,
  placeScore,
  matchMarket,
  resolveDistrict,
  type Geometry,
  type MarketMatch,
  type TownPoint,
  type YardPoint,
} from "../lib/geo/places"

/**
 * Free, offline-first reference data for one or more Karnataka districts. Never writes to the DB.
 *
 *   npm run places -- download                 fetch open boundary files + OSM APMC yards into data/geo/
 *   npm run places -- coverage                 which districts/markets report our crops on data.gov.in today
 *   npm run places -- villages                 data/seed/villages.json (census villages + HQ towns)
 *   npm run places -- mandis [--days 30]       supabase/seed/mandi-candidates.json from markets that reported
 *                                              in the last N days (history dataset) or today
 *   npm run places -- mandis --input m.json    same, from [{ market, district }]
 *   npm run places -- mandis --nominatim       also try OpenStreetMap Nominatim for markets with no offline match
 *   npm run places -- history                  past prices (since ~2010) for in-scope mandis in mandi-candidates.json
 *                                              and our crops -> data/backfill/*.csv for npm run backfill
 *
 * District scope: --districts "Kolar,Chikkaballapura", else PLACES_DISTRICTS, else
 * INGEST_DISTRICTS. Any spelling works (Chikkaballapur, Kalburgi, Bengaluru South...).
 * With none set, villages/mandis cover the whole state.
 *
 * Sources (all free):
 *   - Census 2011 district / taluk / village boundaries + HQ points, from
 *     github.com/datta07/INDIAN-SHAPEFILES (MIT). 30 districts: Vijayanagara
 *     (2021) is inside Ballari there.
 *   - APMC yards from OpenStreetMap via Overpass (ODbL, © OpenStreetMap contributors).
 *   - Optional: Nominatim search (OSM usage policy: ≤ 1 request/second, cached).
 *
 * Then load into Supabase with:
 *   npm run seed -- --villages data/seed/villages.json --mandis supabase/seed/mandi-candidates.json
 */

const GEO_DIR = "data/geo"
const SHAPES_BASE = "https://raw.githubusercontent.com/datta07/INDIAN-SHAPEFILES/master/STATES/KARNATAKA"
const FILES = {
  districts: "KARNATAKA_DISTRICTS.geojson",
  taluks: "KARNATAKA_SUBDISTRICTS.geojson",
  districtHq: "KARNATAKA District Hq.geojson",
  talukHq: "KARNATAKA Sub District Hq.geojson",
  villages: "KARNATAKA_VILLAGES.geojson",
} as const
const OSM_FILE = `${GEO_DIR}/osm-apmc.json`
const NOMINATIM_CACHE = `${GEO_DIR}/nominatim-cache.json`
const VILLAGES_OUT = "data/seed/villages.json"
const COVERAGE_DIR = `${GEO_DIR}/coverage`
// data.gov.in commodity names for our crops; same strings as crop_aliases (migrations 0001, 0003).
const CROP_ALIASES: Record<string, string> = {
  "ragi(finger millet)": "ragi",
  "ragi (finger millet)": "ragi",
  "red gram/arhar/tur(whole)": "tur",
  "arhar (tur/red gram)(whole)": "tur",
  tomato: "tomato",
}
const MANDIS_OUT = "supabase/seed/mandi-candidates.json"
const OVERPASS_URLS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"]
const KARNATAKA_BBOX = "11.5,74.0,18.5,78.6"
const USER_AGENT = "mandi-saathi-reference-builder/0.1 (open-source prototype)"
const NOMINATIM_DELAY_MS = 1100
const DATA_GOV_BASE = "https://api.data.gov.in/resource"
// data.gov.in answers 10-100 rows in about a second but can hang for minutes on
// 500+, so page small and retry.
const DATA_GOV_PAGE = 100
const DATA_GOV_TRIES = 4
// "Variety-wise Daily Market Prices Data of Commodity": history back to ~2010,
// updated daily, same key. Field names are capitalised (Market, District, ...).
const HISTORY_RESOURCE_ID = process.env.DATA_GOV_HISTORY_RESOURCE_ID || DATA_GOV_HISTORY_RESOURCE_ID

interface Feature<P> {
  properties: P
  geometry: Geometry | { type: "Point"; coordinates: [number, number] }
}

function readJson<T>(path: string): T {
  if (!existsSync(path)) throw new Error(`${path} missing. Run: npm run places -- download`)
  return JSON.parse(readFileSync(path, "utf8")) as T
}

function writeJson(path: string, value: unknown): void {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, JSON.stringify(value, null, 2) + "\n")
}

function geoPath(file: string): string {
  return `${GEO_DIR}/${file.replace(/ /g, "_")}`
}

function titleCase(s: string): string {
  return s.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase())
}

// ---------------------------------------------------------------------------
// download
// ---------------------------------------------------------------------------

async function download(refresh: boolean): Promise<void> {
  mkdirSync(GEO_DIR, { recursive: true })
  for (const file of Object.values(FILES)) {
    const out = geoPath(file)
    if (existsSync(out) && !refresh) {
      console.log(`have ${out}`)
      continue
    }
    const url = `${SHAPES_BASE}/${encodeURIComponent(file)}`
    console.log(`fetch ${url}`)
    const res = await fetch(url, { signal: AbortSignal.timeout(300_000) })
    if (!res.ok) throw new Error(`${url} -> ${res.status}`)
    writeFileSync(out, Buffer.from(await res.arrayBuffer()))
  }

  if (existsSync(OSM_FILE) && !refresh) {
    console.log(`have ${OSM_FILE}`)
    return
  }
  const query = `[out:json][timeout:250][bbox:${KARNATAKA_BBOX}];(node["name"~"APMC|A\\\\.P\\\\.M\\\\.C|Market Yard|Krishi Utpanna",i];way["name"~"APMC|A\\\\.P\\\\.M\\\\.C|Market Yard|Krishi Utpanna",i];);out center tags;`
  for (const url of OVERPASS_URLS) {
    console.log(`overpass ${url}`)
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "User-Agent": USER_AGENT, "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ data: query }),
        signal: AbortSignal.timeout(300_000),
      })
      if (!res.ok) {
        console.log(`  ${res.status}, trying next mirror`)
        continue
      }
      const body = await res.text()
      // Overpass answers 200 with an HTML error page when a mirror is broken.
      if (!body.trimStart().startsWith("{")) {
        console.log("  not JSON (mirror error page), trying next mirror")
        continue
      }
      writeFileSync(OSM_FILE, body)
      console.log(`wrote ${OSM_FILE}`)
      return
    } catch (err) {
      console.log(`  ${(err as Error).message}, trying next mirror`)
    }
  }
  console.log("Overpass unavailable (it is often busy). Re-run later; mandis still match to town points without it.")
}

// ---------------------------------------------------------------------------
// shared loaders
// ---------------------------------------------------------------------------

interface DistrictShape {
  name: string
  geometry: Geometry
}

function loadDistricts(): DistrictShape[] {
  const fc = readJson<{ features: Feature<{ dtname: string }>[] }>(geoPath(FILES.districts))
  return fc.features.map((f) => ({ name: f.properties.dtname, geometry: f.geometry as Geometry }))
}

function canonicalDistrict(raw: string, districts: DistrictShape[]): string | null {
  return resolveDistrict(
    raw,
    districts.map((d) => d.name)
  )
}

/** Census 2011 names of the districts in scope, or null for the whole state. */
function districtScope(arg: string | undefined, districts: DistrictShape[]): string[] | null {
  const raw = arg ?? process.env.PLACES_DISTRICTS ?? process.env.INGEST_DISTRICTS ?? ""
  const names = raw
    .split(",")
    .map((d) => d.trim())
    .filter(Boolean)
  if (names.length === 0) return null
  return names.map((n) => {
    const c = canonicalDistrict(n, districts)
    if (!c)
      throw new Error(
        `Unknown district "${n}". Known: ${districts
          .map((d) => d.name)
          .sort()
          .join(", ")}`
      )
    return c
  })
}

function describeScope(scope: string[] | null): string {
  return scope ? scope.join(", ") : "all of Karnataka"
}

function loadTowns(districts: DistrictShape[], includeVillages: boolean): TownPoint[] {
  const towns: TownPoint[] = []
  const hq = readJson<{
    features: Feature<{ DTNAME: string; DIST_HQNM?: string; LOC_NAME?: string }>[]
  }>(geoPath(FILES.districtHq))
  for (const f of hq.features) {
    if (f.geometry.type !== "Point") continue
    const district = canonicalDistrict(f.properties.DTNAME, districts)
    const name = f.properties.DIST_HQNM ?? f.properties.LOC_NAME
    if (!district || !name) continue
    const [lng, lat] = f.geometry.coordinates
    towns.push({ name, district, kind: "district_hq", lat, lng })
  }
  const thq = readJson<{
    features: Feature<{ dtname: string; LOC_NAME?: string; NAME11?: string }>[]
  }>(geoPath(FILES.talukHq))
  for (const f of thq.features) {
    if (f.geometry.type !== "Point") continue
    const district = canonicalDistrict(f.properties.dtname, districts)
    const name = f.properties.LOC_NAME ?? f.properties.NAME11
    if (!district || !name) continue
    const [lng, lat] = f.geometry.coordinates
    towns.push({ name, district, kind: "taluk_hq", lat, lng })
  }
  if (includeVillages) {
    for (const v of villageRows(districts)) {
      towns.push({ name: v.name, district: v.district, kind: "village", lat: v.lat, lng: v.lng })
    }
  }
  return towns
}

const NON_YARD =
  /\b(road|rd|circle|hotel|bank|branch|police|lorry|bus|stand|brt|layout|nagar|school|temple|hospital|petrol)\b/i

function loadYards(): YardPoint[] {
  if (!existsSync(OSM_FILE)) {
    console.log(`(${OSM_FILE} missing: matching to town points only)`)
    return []
  }
  const osm = JSON.parse(readFileSync(OSM_FILE, "utf8")) as {
    elements: {
      type: string
      id: number
      lat?: number
      lon?: number
      center?: { lat: number; lon: number }
      tags?: Record<string, string>
    }[]
  }
  return osm.elements.flatMap((e) => {
    const name = e.tags?.name ?? ""
    const c = e.center ?? (e.lat !== undefined && e.lon !== undefined ? { lat: e.lat, lon: e.lon } : null)
    if (!c || !name || NON_YARD.test(name) || e.tags?.highway) return []
    return [{ name, osmId: `${e.type}/${e.id}`, lat: c.lat, lng: c.lon }]
  })
}

// ---------------------------------------------------------------------------
// villages
// ---------------------------------------------------------------------------

export interface VillageOut {
  source_id: string
  name: string
  taluk: string | null
  district: string
  lat: number
  lng: number
}

/** "Somnathpur RF", "Moyar Reserved Forest", "Berambadi District Forest Blo..." */
const FOREST_BLOCK = /\b(r\.?\s?f\.?|reserved?\s+forest|state\s+forest|district\s+forest)(\b|$)/i

function villageRows(districts: DistrictShape[]): VillageOut[] {
  const fc = readJson<{
    features: Feature<{
      VILCODE11?: string
      VILNAME11?: string
      VILNAM_SOI?: string
      SDTNAME?: string
      DTNAME: string
      OBJECTID: number
    }>[]
  }>(geoPath(FILES.villages))
  const out: VillageOut[] = []
  const seenIds = new Set<string>()
  for (const f of fc.features) {
    if (f.geometry.type === "Point") continue
    const census = f.properties.VILNAME11?.trim()
    const soi = f.properties.VILNAM_SOI?.trim()
    // Reserve/district forest blocks are polygons in the file but nobody lives there.
    if (FOREST_BLOCK.test(`${census ?? ""} ${soi ?? ""}`)) continue
    const c = centroid(f.geometry as Geometry)
    const district = canonicalDistrict(f.properties.DTNAME, districts)
    if (!c || !district) continue
    // ~3.3k polygons have a blank census code (only an SOI name); some codes
    // repeat because one village is split into several polygons. OBJECTID is
    // unique per polygon, so it disambiguates both cases.
    const code = f.properties.VILCODE11?.trim()
    let id = code ? `census2011:${code}` : `soi:${f.properties.OBJECTID}`
    if (seenIds.has(id)) id = `${id}:p${f.properties.OBJECTID}`
    seenIds.add(id)
    const base = {
      taluk: f.properties.SDTNAME ? titleCase(f.properties.SDTNAME) : null,
      district,
      lat: c.lat,
      lng: c.lng,
    }
    // The two name fields disagree for ~7% of polygons; keep both so either spelling resolves.
    const names = [census, soi].filter((n): n is string => Boolean(n)).map(titleCase)
    const unique = [...new Set(names.map((n) => n.toLowerCase()))].map((l) => names.find((n) => n.toLowerCase() === l)!)
    unique.forEach((name, i) => out.push({ ...base, name, source_id: i === 0 ? id : `${id}:alt` }))
  }
  return out
}

function buildVillages(scopeArg?: string): void {
  const districts = loadDistricts()
  const scope = districtScope(scopeArg, districts)
  const inScope = (d: string) => !scope || scope.includes(d)
  const rows = villageRows(districts).filter((r) => inScope(r.district))
  // Taluk/district HQ towns are not census villages; add them so "Mulbagal" etc. resolve.
  for (const t of loadTowns(districts, false).filter((t) => inScope(t.district))) {
    rows.push({
      source_id: `hq:${t.kind}:${t.district}:${t.name}`.toLowerCase(),
      name: t.name,
      taluk: null,
      district: t.district,
      lat: t.lat,
      lng: t.lng,
    })
  }
  writeJson(VILLAGES_OUT, rows)
  const perDistrict = new Map<string, number>()
  for (const r of rows) perDistrict.set(r.district, (perDistrict.get(r.district) ?? 0) + 1)
  console.log(`wrote ${VILLAGES_OUT}: ${rows.length} places in ${describeScope(scope)}`)
  for (const [d, n] of [...perDistrict].sort()) console.log(`  ${d}: ${n}`)
}

// ---------------------------------------------------------------------------
// mandis
// ---------------------------------------------------------------------------

interface MarketInput {
  market: string
  district: string // data.gov.in spelling, kept for ingest matching
}

const marketsFileSchema = z.array(z.object({ market: z.string().min(1), district: z.string().min(1) })).min(1)

async function dataGovPage<T>(
  params: Record<string, string>,
  offset: number,
  resourceId: string | undefined = process.env.DATA_GOV_RESOURCE_ID
): Promise<T[]> {
  const apiKey = process.env.DATA_GOV_API_KEY
  if (!apiKey || !resourceId) throw new Error("Set DATA_GOV_API_KEY and DATA_GOV_RESOURCE_ID")
  const url = new URL(`${DATA_GOV_BASE}/${resourceId}`)
  url.searchParams.set("api-key", apiKey)
  url.searchParams.set("format", "json")
  url.searchParams.set("limit", String(DATA_GOV_PAGE))
  url.searchParams.set("offset", String(offset))
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v)
  let last: unknown
  for (let attempt = 1; attempt <= DATA_GOV_TRIES; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(30_000) })
      if (!res.ok) throw new Error(`data.gov.in ${res.status} at offset ${offset}`)
      return ((await res.json()) as { records?: T[] }).records ?? []
    } catch (err) {
      last = err
      // 429 = rate limited: wait much longer than for a dropped connection.
      const limited = err instanceof Error && / 429 /.test(err.message)
      await new Promise((r) => setTimeout(r, (limited ? 20_000 : 2000) * attempt))
    }
  }
  throw new Error(`data.gov.in failed at offset ${offset}: ${(last as Error).message}`)
}

/** Every row of the "current daily" feed for the state, in small pages. */
async function dataGovAll<T>(state: string): Promise<T[]> {
  const out: T[] = []
  for (let offset = 0; ; offset += DATA_GOV_PAGE) {
    const rows = await dataGovPage<T>({ "filters[state]": state }, offset)
    out.push(...rows)
    if (rows.length < DATA_GOV_PAGE) return out
  }
}

async function fetchMarkets(): Promise<MarketInput[]> {
  const state = process.env.INGEST_STATE ?? "Karnataka"
  const seen = new Map<string, MarketInput>()
  for (const r of await dataGovAll<{ market?: string; district?: string }>(state)) {
    if (!r.market || !r.district) continue
    const key = `${r.market.trim().toLowerCase()}|${r.district.trim().toLowerCase()}`
    if (!seen.has(key)) seen.set(key, { market: r.market.trim(), district: r.district.trim() })
  }
  console.log(
    `data.gov.in: ${seen.size} distinct markets in ${state} today (the feed only lists markets that reported)`
  )
  return [...seen.values()]
}

/**
 * Markets that reported anything in the state on each of the last `days` days.
 * Each finished day is cached in data/geo/markets/, so a rerun after a network
 * failure resumes; a day that still fails is skipped and named.
 */
async function recentMarkets(state: string, days: number): Promise<MarketInput[]> {
  const seen = new Map<string, MarketInput>()
  const failed: string[] = []
  const today = Date.now()
  for (let back = 1; back <= days; back++) {
    const iso = new Date(today - back * 86_400_000).toISOString().slice(0, 10)
    const ddmmyyyy = `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`
    const cacheFile = `${GEO_DIR}/markets/${state.toLowerCase()}-${iso}.json`
    let dayMarkets: MarketInput[]
    if (existsSync(cacheFile)) {
      dayMarkets = JSON.parse(readFileSync(cacheFile, "utf8")) as MarketInput[]
    } else {
      try {
        const byKey = new Map<string, MarketInput>()
        for (let offset = 0; ; offset += DATA_GOV_PAGE) {
          const rows = await dataGovPage<{ Market?: string; District?: string }>(
            { "filters[State]": state, "filters[Arrival_Date]": ddmmyyyy },
            offset,
            HISTORY_RESOURCE_ID
          )
          for (const r of rows) {
            if (!r.Market || !r.District) continue
            byKey.set(`${r.Market.trim().toLowerCase()}|${r.District.trim().toLowerCase()}`, {
              market: r.Market.trim(),
              district: r.District.trim(),
            })
          }
          if (rows.length < DATA_GOV_PAGE) break
        }
        dayMarkets = [...byKey.values()]
        writeJson(cacheFile, dayMarkets)
      } catch (err) {
        failed.push(`${ddmmyyyy} (${(err as Error).message})`)
        continue
      }
    }
    for (const m of dayMarkets) seen.set(`${m.market.toLowerCase()}|${m.district.toLowerCase()}`, m)
    console.log(`  ${ddmmyyyy}: ${dayMarkets.length} markets that day, ${seen.size} distinct so far`)
  }
  if (failed.length) console.log(`  skipped ${failed.length} day(s), rerun to retry: ${failed.join("; ")}`)
  return [...seen.values()]
}

// ---------------------------------------------------------------------------
// coverage: which districts actually report our crops
// ---------------------------------------------------------------------------

interface PriceRecord {
  district?: string
  market?: string
  commodity?: string
  arrival_date?: string
}

interface CoverageSnapshot {
  fetched_at: string
  arrival_dates: string[]
  districts: Record<string, { markets: string[]; rows: number; crops: Record<string, string[]> }>
}

/**
 * Today's snapshot of who reports what, saved per day so repeated runs show
 * which districts report our crops reliably (the feed only has today's rows).
 */
async function coverage(): Promise<void> {
  const rows = await dataGovAll<PriceRecord>(process.env.INGEST_STATE ?? "Karnataka")
  const snap: CoverageSnapshot = {
    fetched_at: new Date().toISOString(),
    arrival_dates: [],
    districts: {},
  }
  const dates = new Set<string>()
  for (const r of rows) {
    if (!r.district || !r.market) continue
    const e = (snap.districts[r.district.trim()] ??= { markets: [], rows: 0, crops: {} })
    e.rows++
    if (!e.markets.includes(r.market.trim())) e.markets.push(r.market.trim())
    const crop = CROP_ALIASES[(r.commodity ?? "").trim().toLowerCase()]
    if (crop) {
      const ms = (e.crops[crop] ??= [])
      if (!ms.includes(r.market.trim())) ms.push(r.market.trim())
    }
    if (r.arrival_date) dates.add(r.arrival_date)
  }
  snap.arrival_dates = [...dates].sort()
  writeJson(`${COVERAGE_DIR}/${snap.fetched_at.slice(0, 10)}.json`, snap)

  const crops = ["ragi", "tur", "tomato"]
  const ours = (e: CoverageSnapshot["districts"][string]) => crops.reduce((n, c) => n + (e.crops[c]?.length ?? 0), 0)
  console.log(`data.gov.in today: ${rows.length} rows, arrival dates ${snap.arrival_dates.join(", ") || "-"}`)
  console.log("district".padEnd(22) + "markets  rows   ragi  tur  tomato  (markets reporting each crop)")
  for (const [d, e] of Object.entries(snap.districts).sort(
    (a, b) => ours(b[1]) - ours(a[1]) || b[1].rows - a[1].rows
  )) {
    console.log(
      d.padEnd(22) +
        String(e.markets.length).padStart(7) +
        String(e.rows).padStart(6) +
        String(e.crops.ragi?.length ?? 0).padStart(7) +
        String(e.crops.tur?.length ?? 0).padStart(5) +
        String(e.crops.tomato?.length ?? 0).padStart(8)
    )
  }

  const files = readdirSync(COVERAGE_DIR)
    .filter((f) => f.endsWith(".json"))
    .sort()
  if (files.length > 1) {
    const days: Record<string, Record<string, number>> = {}
    for (const f of files) {
      const snapF = JSON.parse(readFileSync(`${COVERAGE_DIR}/${f}`, "utf8")) as CoverageSnapshot
      for (const [d, e] of Object.entries(snapF.districts)) {
        for (const c of Object.keys(e.crops)) (days[d] ??= {})[c] = (days[d]?.[c] ?? 0) + 1
      }
    }
    console.log(`\nDays reporting each crop, over ${files.length} saved snapshots:`)
    for (const [d, byCrop] of Object.entries(days).sort()) {
      console.log(`  ${d.padEnd(20)} ${crops.map((c) => `${c} ${byCrop[c] ?? 0}`).join("  ")}`)
    }
  } else {
    console.log("\nRun this on a few more days: one day is a snapshot, not a pattern.")
  }
}

type NominatimCache = Record<string, { lat: string; lon: string; display_name: string; type?: string }[]>

async function nominatim(query: string, cache: NominatimCache): Promise<NominatimCache[string]> {
  if (cache[query]) return cache[query]
  await new Promise((r) => setTimeout(r, NOMINATIM_DELAY_MS))
  const url = new URL("https://nominatim.openstreetmap.org/search")
  url.searchParams.set("q", query)
  url.searchParams.set("format", "jsonv2")
  url.searchParams.set("countrycodes", "in")
  url.searchParams.set("limit", "5")
  const res = await fetch(url, {
    headers: { "User-Agent": USER_AGENT },
    signal: AbortSignal.timeout(30_000),
  })
  if (!res.ok) throw new Error(`nominatim ${res.status}`)
  cache[query] = (await res.json()) as NominatimCache[string]
  writeJson(NOMINATIM_CACHE, cache)
  return cache[query]
}

export interface MandiCandidate extends MarketMatch {
  market: string
  district: string
  census_district: string | null
}

async function buildMandis(opts: {
  input?: string
  useNominatim: boolean
  includeVillages: boolean
  districts?: string
  days: number
}): Promise<void> {
  let markets: MarketInput[]
  if (opts.input) {
    markets = marketsFileSchema.parse(JSON.parse(readFileSync(opts.input, "utf8")))
  } else {
    const state = process.env.INGEST_STATE ?? "Karnataka"
    console.log(`markets that reported in ${state} over the last ${opts.days} days (history dataset) + today:`)
    const byKey = new Map<string, MarketInput>()
    for (const m of [...(await recentMarkets(state, opts.days)), ...(await fetchMarkets())]) {
      byKey.set(`${m.market.toLowerCase()}|${m.district.toLowerCase()}`, m)
    }
    markets = [...byKey.values()]
  }
  const districts = loadDistricts()
  const scope = districtScope(opts.districts, districts)
  const towns = loadTowns(districts, opts.includeVillages)
  const yards = loadYards()
  const cache: NominatimCache = existsSync(NOMINATIM_CACHE) ? JSON.parse(readFileSync(NOMINATIM_CACHE, "utf8")) : {}

  const out: MandiCandidate[] = []
  for (const m of markets) {
    const district = canonicalDistrict(m.district, districts)
    const shape = districts.find((d) => d.name === district) ?? null
    let match = matchMarket({
      market: m.market,
      district,
      districtGeometry: shape?.geometry ?? null,
      towns,
      yards,
    })

    if (match.status === "unmatched" && opts.useNominatim && shape) {
      const hits = await nominatim(`${m.market}, ${m.district}, Karnataka, India`, cache)
      const inside = hits.find((h) => geometryContains(shape.geometry, { lat: Number(h.lat), lng: Number(h.lon) }))
      if (inside) {
        match = {
          status: "review",
          precision: "town",
          lat: Number(inside.lat),
          lng: Number(inside.lon),
          matchedName: inside.display_name,
          source: "osm:nominatim",
          score: 0,
          notes: [`nominatim hit inside ${shape.name} (${inside.type ?? "place"}); check it`],
        }
      }
    }
    out.push({ market: m.market, district: m.district, census_district: district, ...match })
  }

  // A farmer's "farther mandi" option can sit in the next district (Kolar -> Chintamani,
  // Chikkaballapura), so keep markets inside the scope plus any within the advice radius
  // of a town in it. Unmatched markets outside the scope are dropped (no point to test).
  let kept = out
  if (scope) {
    const scopeTowns = loadTowns(districts, false).filter((t) => scope.includes(t.district))
    const reachKm = CALC_CONFIG.FAR_MANDI_MAX_KM / CALC_CONFIG.ROAD_FACTOR
    kept = out.filter((o) => {
      if (o.census_district && scope.includes(o.census_district)) return true
      if (o.lat === null || o.lng === null) return false
      const p = { lat: o.lat, lng: o.lng }
      return scopeTowns.some((t) => haversineKm(t, p) <= reachKm)
    })
    console.log(
      `scope ${describeScope(scope)}: kept ${kept.length} of ${out.length} markets (inside, or within ${CALC_CONFIG.FAR_MANDI_MAX_KM} road km)`
    )
  }

  kept.sort((a, b) => a.district.localeCompare(b.district) || a.market.localeCompare(b.market))
  writeJson(MANDIS_OUT, kept)
  const count = (st: string) => kept.filter((o) => o.status === st).length
  console.log(
    `wrote ${MANDIS_OUT}: ok=${count("ok")} review=${count("review")} unmatched=${count("unmatched")} (yard-precision ${kept.filter((o) => o.precision === "yard").length})`
  )
  for (const o of kept.filter((x) => x.status !== "ok")) {
    console.log(`  ${o.status.padEnd(9)} ${o.market} (${o.district}) ${o.matchedName ?? ""} ${o.notes.join("; ")}`)
  }
}

// ---------------------------------------------------------------------------
// history: past prices for the mandis in scope -> data/backfill/*.csv
// ---------------------------------------------------------------------------

const BACKFILL_DIR = "data/backfill"
const HISTORY_CACHE_DIR = `${GEO_DIR}/history`
const HISTORY_MARKET_MIN_SCORE = 0.85 // skeleton match for old spellings (Mulabagilu -> Mulbagal: 0.90)

interface HistoryRecord {
  Arrival_Date?: string
  Commodity?: string
  District?: string
  Market?: string
  Min_Price?: string | number
  Max_Price?: string | number
  Modal_Price?: string | number
}

function csvCell(v: string | number | undefined): string {
  const t = String(v ?? "")
  return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t
}

/**
 * For every data.gov.in district that has a usable mandi in mandi-candidates.json,
 * download all history rows of our crops (every commodity spelling in
 * CROP_ALIASES) and write one CSV per district + crop for scripts/backfill-prices.ts.
 * Old market names ("Bangarpet", "Mulabagilu") are rewritten to the current
 * mandi ("Bangarpet APMC", "Mulbagal APMC") by exact normalised name or a clear
 * consonant-skeleton match, so ingest and backfill land on one mandi row.
 * Rows for markets we have no point for are dropped and listed.
 * Each finished page is cached, so an interrupted run resumes.
 */
async function buildHistory(opts: { includeReview: boolean; districts?: string }): Promise<void> {
  const candidates = JSON.parse(readFileSync(MANDIS_OUT, "utf8")) as MandiCandidate[]
  // Forecasts are read for the farmer's nearest mandi, which sits inside the
  // scope districts; neighbouring districts' history is optional (--districts).
  const scope = districtScope(opts.districts, loadDistricts())
  const mapped = candidates.filter(
    (c) => (c.status === "ok" || (opts.includeReview && c.status === "review")) && c.lat !== null
  )
  const queryDistricts = [
    ...new Set(
      mapped
        .filter((c) => !scope || (c.census_district !== null && scope.includes(c.census_district)))
        .map((c) => c.district)
    ),
  ]
  if (queryDistricts.length === 0)
    throw new Error(`No usable mandis in ${MANDIS_OUT}. Run: npm run places -- mandis --districts ...`)
  // History rows use pre-2007 districts (Chintamani is filed under "Kolar") and old
  // spellings ("Mulabagilu" = Mulbagal APMC), so match market names against every
  // mapped mandi, not just the queried district's.
  const matchCache = new Map<string, MandiCandidate | null>()
  const unmatched = new Map<string, number>()
  const mandiFor = (raw: string): MandiCandidate | null => {
    const key = normalizeName(raw)
    if (!matchCache.has(key)) {
      const exact = mapped.filter((m) => normalizeName(m.market) === key)
      let hit: MandiCandidate | null = exact.length === 1 ? exact[0] : null
      if (exact.length === 0) {
        const [best, second] = mapped
          .map((m) => ({ m, score: placeScore(key, normalizeName(m.market)) }))
          .sort((a, b) => b.score - a.score)
        if (best && best.score >= HISTORY_MARKET_MIN_SCORE && (!second || best.score - second.score >= 0.1))
          hit = best.m
      }
      matchCache.set(key, hit)
    }
    const hit = matchCache.get(key) ?? null
    if (!hit) unmatched.set(raw, (unmatched.get(raw) ?? 0) + 1)
    return hit
  }
  const state = process.env.INGEST_STATE ?? "Karnataka"

  const cropOf = (commodity: string) => CROP_ALIASES[commodity.trim().toLowerCase()]
  const spellings = Object.keys(CROP_ALIASES)
  mkdirSync(BACKFILL_DIR, { recursive: true })

  const incomplete: string[] = []
  for (const district of queryDistricts) {
    const out = new Map<string, string[]>() // crop -> csv lines
    const partialCrops = new Set<string>()
    for (const spelling of spellings) {
      try {
        // data.gov.in filters are case-sensitive; CROP_ALIASES keys are lower-case,
        // so query the original casing the feed uses.
        const commodity = HISTORY_COMMODITY_CASE[spelling] ?? spelling
        let total = 0
        for (let offset = 0; ; offset += DATA_GOV_PAGE) {
          // Encode each non-word character separately: "Ragi (Finger Millet)" and
          // "Ragi(Finger Millet)" are different datasets and must not share a cache file.
          const cacheKey = `${state}-${district}-${commodity}-${offset}`.replace(
            /[^\w-]/g,
            (c) => `_${c.charCodeAt(0).toString(16)}`
          )
          const cacheFile = `${HISTORY_CACHE_DIR}/${cacheKey}.json`
          let rows: HistoryRecord[]
          if (existsSync(cacheFile)) rows = JSON.parse(readFileSync(cacheFile, "utf8")) as HistoryRecord[]
          else {
            rows = await dataGovPage<HistoryRecord>(
              {
                "filters[State]": state,
                "filters[District]": district,
                "filters[Commodity]": commodity,
              },
              offset,
              HISTORY_RESOURCE_ID
            )
            writeJson(cacheFile, rows)
          }
          for (const r of rows) {
            const crop = cropOf(r.Commodity ?? "")
            if (!crop || !r.Market || !r.Arrival_Date) continue
            const mandi = mandiFor(r.Market)
            if (!mandi) continue
            const lines = out.get(crop) ?? []
            lines.push(
              [mandi.market, mandi.district, r.Commodity, r.Arrival_Date, r.Min_Price, r.Max_Price, r.Modal_Price]
                .map(csvCell)
                .join(",")
            )
            out.set(crop, lines)
          }
          total += rows.length
          process.stdout.write(`\r  ${district} / ${commodity}: ${total} rows`)
          if (rows.length < DATA_GOV_PAGE) break
        }
        process.stdout.write("\n")
      } catch (err) {
        // Usually HTTP 429. Keep what we have; a rerun resumes from the cache.
        process.stdout.write("\n")
        partialCrops.add(CROP_ALIASES[spelling])
        incomplete.push(`${district} / ${HISTORY_COMMODITY_CASE[spelling] ?? spelling}: ${(err as Error).message}`)
      }
    }
    for (const [crop, lines] of out) {
      const file = `${BACKFILL_DIR}/datagov-${district.toLowerCase().replace(/\W+/g, "-")}-${crop}.csv`
      writeFileSync(
        file,
        ["market,district,commodity,arrival_date,min_price,max_price,modal_price", ...lines].join("\n") + "\n"
      )
      console.log(
        `wrote ${file}: ${lines.length} rows for ${new Set(lines.map((l) => l.split(",")[0])).size} mandis` +
          (partialCrops.has(crop) ? " (PARTIAL)" : "")
      )
    }
  }
  if (unmatched.size) {
    console.log(
      `skipped rows from markets with no mapped mandi: ${[...unmatched].map(([m, n]) => `${m} (${n})`).join(", ")}`
    )
  }
  if (incomplete.length) {
    console.log(`incomplete (rerun later; finished pages are cached):\n  ${incomplete.join("\n  ")}`)
  }
  console.log("next: npm run backfill (loads data/backfill/*.csv), then npm run forecasts and npm run backtest")
}

/** Feed casing of each commodity spelling (data.gov.in filters are case-sensitive). */
const HISTORY_COMMODITY_CASE: Record<string, string> = {
  "ragi(finger millet)": "Ragi(Finger Millet)",
  "ragi (finger millet)": "Ragi (Finger Millet)",
  "red gram/arhar/tur(whole)": "Red gram/Arhar/Tur(whole)",
  "arhar (tur/red gram)(whole)": "Arhar (Tur/Red Gram)(Whole)",
  tomato: "Tomato",
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  const [cmd, ...rest] = process.argv.slice(2)
  const flag = (f: string) => rest.includes(f)
  const value = (f: string) => {
    const i = rest.indexOf(f)
    return i >= 0 ? rest[i + 1] : undefined
  }
  switch (cmd) {
    case "download":
      return download(flag("--refresh"))
    case "coverage":
      return coverage()
    case "history":
      return buildHistory({
        includeReview: flag("--include-review"),
        districts: value("--districts"),
      })
    case "villages":
      return buildVillages(value("--districts"))
    case "mandis":
      return buildMandis({
        input: value("--input"),
        useNominatim: flag("--nominatim"),
        includeVillages: flag("--villages"),
        districts: value("--districts"),
        days: Number(value("--days") ?? 30),
      })
    default:
      console.log(
        'usage: npm run places -- download | coverage | villages [--districts "A,B"] | mandis [--districts "A,B"] [--days 30] [--input file.json] [--nominatim] [--villages] | history [--districts "A,B"] [--include-review]'
      )
      process.exit(cmd ? 1 : 0)
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error((err as Error).message)
    process.exit(1)
  })
}
