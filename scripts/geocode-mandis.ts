import { createHash } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname } from "node:path"
import { pathToFileURL } from "node:url"
import { z } from "zod"

/**
 * Geocode mandi names to coordinates with the Ola Maps Geocoding API.
 *
 * This is an ENRICHMENT step, not part of `npm run ingest`:
 *   - it never writes to the database
 *   - it never invents coordinates
 *   - it writes a reviewable candidate file you copy into reference.json
 *
 * Usage:
 *   npm run geocode                            # markets from data.gov.in (INGEST_* env)
 *   npm run geocode -- --input markets.json    # [{ market | name, district, state? }]
 *   npm run geocode -- --limit 10 --min-score 0.85
 *   npm run geocode -- --refresh               # ignore the response cache
 *
 * Output: supabase/seed/mandi-candidates.json (machine output, review before use)
 * Cache:  .geocode-cache.json (gitignored; avoids re-billing repeat queries)
 */

const OLA_GEOCODE_URL = "https://api.olamaps.io/places/v1/geocode"
const DATA_GOV_BASE = "https://api.data.gov.in/resource"
const CACHE_FILE = ".geocode-cache.json"
const DEFAULT_OUT = "supabase/seed/mandi-candidates.json"

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface OlaAddressComponent {
  types?: string[]
  short_name?: string
  long_name?: string
}

export interface OlaGeocodeResult {
  formatted_address?: string
  name?: string | null
  types?: string[]
  /** Array per the Ola OpenAPI spec, but tolerate a bare string. */
  layer?: string[] | string
  place_id?: string
  geometry?: {
    location?: { lat?: number; lng?: number }
    location_type?: string
  }
  address_components?: OlaAddressComponent[]
}

export interface MarketInput {
  market: string
  district: string
  state: string
}

/** How precise the match is. Anything below "area" is a town/district centroid. */
export type Precision = "yard" | "area" | "town" | "district"

export type MatchStatus = "ok" | "review" | "unmatched"

export interface GeocodeCandidate {
  formatted_address: string
  lat: number
  lng: number
  precision: Precision
  layer: string[]
  place_id: string
  score: number
  reasons: string[]
}

export interface GeocodeOutcome {
  market: string
  district: string
  query: string
  status: MatchStatus
  lat: number | null
  lng: number | null
  precision: Precision | null
  score: number
  formatted_address: string | null
  layer: string[]
  place_id: string | null
  alternatives: GeocodeCandidate[]
  error?: string
}

// ---------------------------------------------------------------------------
// Text helpers
// ---------------------------------------------------------------------------

/**
 * Words that appear in almost every mandi name and must not inflate a name
 * match, otherwise "APMC Market Yard" matches every town in the state.
 */
const STOPWORDS = new Set([
  "apmc",
  "market",
  "yard",
  "mandi",
  "agricultural",
  "produce",
  "regulated",
  "committee",
  "samiti",
  "krishi",
  "upaj",
  "sub",
  "new",
  "old",
  "main",
  "road",
  "india",
  "the",
  "and",
  "of",
])

export function normalizeText(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
}

function tokens(s: string): string[] {
  return normalizeText(s)
    .split(" ")
    .filter((t) => t.length > 1 && !STOPWORDS.has(t))
}

export function layerList(layer: OlaGeocodeResult["layer"]): string[] {
  if (!layer) return []
  return (Array.isArray(layer) ? layer : [layer]).map((l) => l.toLowerCase())
}

// ---------------------------------------------------------------------------
// Scoring (pure)
// ---------------------------------------------------------------------------

type DistrictVerdict = "match" | "other" | "absent"

function districtVerdict(result: OlaGeocodeResult, district: string): DistrictVerdict {
  const wanted = normalizeText(district)
  if (!wanted) return "absent"

  const components = result.address_components ?? []
  const admin = components.filter((c) =>
    (c.types ?? []).some(
      (t) => t === "administrative_area_level_2" || t === "administrative_area_level_3"
    )
  )
  const names = admin
    .flatMap((c) => [c.long_name, c.short_name])
    .filter((n): n is string => Boolean(n))
    .map(normalizeText)

  const hit = names.some((n) => {
    if (!n) return false
    if (n === wanted) return true
    if (n.includes(wanted)) return true
    // "Kolar District" vs "Kolar" is already covered above; only allow the
    // reverse direction for names long enough to be meaningful.
    return n.length >= 4 && wanted.includes(n)
  })
  if (hit) return "match"
  if (admin.length) return "other"

  // POI results can arrive without admin components. Fall back to the
  // formatted address, but skip the first segment: it is the place's own name,
  // which is exactly how "Kolar" (a town in Bengaluru Urban) looks like a
  // district match when you search the whole string.
  const segments = (result.formatted_address ?? "")
    .split(",")
    .slice(1)
    .map(normalizeText)
  if (segments.some((s) => s.includes(wanted))) return "match"

  return "absent"
}

/**
 * Score a candidate 0..1. Deliberately conservative: a district mismatch is
 * penalised harder than any name similarity can recover.
 */
export function scoreCandidate(
  result: OlaGeocodeResult,
  input: Pick<MarketInput, "market" | "district" | "state">
): { score: number; reasons: string[] } {
  const reasons: string[] = []
  let score = 0

  const verdict = districtVerdict(result, input.district)
  if (verdict === "match") {
    score += 0.35
    reasons.push("district_match+0.35")
  } else if (verdict === "other") {
    score -= 0.4
    reasons.push("district_mismatch-0.40")
  } else {
    score -= 0.15
    reasons.push("district_absent-0.15")
  }

  const stateComponent = (result.address_components ?? []).find((c) =>
    (c.types ?? []).includes("administrative_area_level_1")
  )
  if (
    input.state &&
    stateComponent?.long_name &&
    normalizeText(stateComponent.long_name).includes(normalizeText(input.state))
  ) {
    score += 0.1
    reasons.push("state_match+0.10")
  }

  const wanted = tokens(input.market)
  const haystack = tokens(`${result.name ?? ""} ${result.formatted_address ?? ""}`)
  const hits = wanted.filter((t) => haystack.includes(t)).length
  const ratio = wanted.length ? hits / wanted.length : 0
  if (ratio > 0) {
    score += 0.4 * ratio
    reasons.push(`name_overlap+${(0.4 * ratio).toFixed(2)}`)
  }

  const layers = layerList(result.layer)
  if (layers.some((l) => ["poi", "venue", "marketplace", "establishment"].includes(l))) {
    score += 0.15
    reasons.push("poi+0.15")
  } else if (layers.some((l) => ["state", "country", "administrative_area_level_1"].includes(l))) {
    score -= 0.35
    reasons.push("too_broad-0.35")
  }

  const text = `${normalizeText(result.name ?? "")} ${normalizeText(result.formatted_address ?? "")}`
  if (/\b(apmc|mandi|market yard|krishi upaj|market committee)\b/.test(text)) {
    score += 0.05
    reasons.push("market_keyword+0.05")
  }

  const clamped = Math.max(0, Math.min(1, score))
  return { score: Math.round(clamped * 100) / 100, reasons }
}

export function classifyPrecision(layer: OlaGeocodeResult["layer"]): Precision {
  const layers = layerList(layer)
  if (layers.some((l) => ["poi", "venue", "marketplace", "establishment"].includes(l))) {
    return "yard"
  }
  if (layers.some((l) => ["sublocality", "neighbourhood"].includes(l))) {
    return "area"
  }
  if (layers.some((l) => ["locality", "city", "town", "village"].includes(l))) {
    return "town"
  }
  return "district"
}

function toCandidate(result: OlaGeocodeResult, input: MarketInput): GeocodeCandidate | null {
  const lat = result.geometry?.location?.lat
  const lng = result.geometry?.location?.lng
  if (typeof lat !== "number" || typeof lng !== "number") return null
  const { score, reasons } = scoreCandidate(result, input)
  return {
    formatted_address: result.formatted_address ?? "",
    lat,
    lng,
    precision: classifyPrecision(result.layer),
    layer: layerList(result.layer),
    place_id: result.place_id ?? "",
    score,
    reasons,
  }
}

/** Pick the best-scoring candidate. Ties break towards higher precision. */
export function pickBest(
  results: OlaGeocodeResult[],
  input: MarketInput
): { best: GeocodeCandidate | null; all: GeocodeCandidate[] } {
  const order: Record<Precision, number> = { yard: 3, area: 2, town: 1, district: 0 }
  const all = results
    .map((r) => toCandidate(r, input))
    .filter((c): c is GeocodeCandidate => c !== null)
    .sort((a, b) => b.score - a.score || order[b.precision] - order[a.precision])
  return { best: all[0] ?? null, all }
}

export function decideStatus(
  best: GeocodeCandidate | null,
  minScore: number
): MatchStatus {
  if (!best) return "unmatched"
  if (best.score >= minScore && best.precision !== "district") return "ok"
  if (best.score >= 0.45) return "review"
  return "unmatched"
}

// ---------------------------------------------------------------------------
// Ola Maps client
// ---------------------------------------------------------------------------

export class OlaAuthError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "OlaAuthError"
  }
}

type Cache = Record<string, { at: string; results: OlaGeocodeResult[] }>

function loadCache(): Cache {
  if (!existsSync(CACHE_FILE)) return {}
  try {
    return JSON.parse(readFileSync(CACHE_FILE, "utf8")) as Cache
  } catch {
    return {}
  }
}

function saveCache(cache: Cache): void {
  writeFileSync(CACHE_FILE, `${JSON.stringify(cache, null, 2)}\n`, "utf8")
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

async function geocode(
  address: string,
  apiKey: string,
  cache: Cache,
  refresh: boolean
): Promise<OlaGeocodeResult[]> {
  if (!refresh && cache[address]) return cache[address].results

  // The API key goes in the query string per Ola's API-key auth method.
  // This runs server-side only; the key never reaches the browser.
  const url = new URL(OLA_GEOCODE_URL)
  url.searchParams.set("address", address)
  url.searchParams.set("language", "en")
  url.searchParams.set("api_key", apiKey)

  const requestId = createHash("sha1").update(address).digest("hex")
  const fetchOnce = () =>
    fetch(url, {
      headers: { "X-Request-Id": requestId },
      signal: AbortSignal.timeout(20_000),
    })

  let res = await fetchOnce()
  if (res.status === 401 || res.status === 403) {
    throw new OlaAuthError(`Ola Maps rejected the API key (HTTP ${res.status}).`)
  }
  if (res.status === 429 || res.status >= 500) {
    await sleep(1_500)
    res = await fetchOnce()
  }
  if (!res.ok) throw new Error(`Ola Maps HTTP ${res.status} for "${address}"`)

  const json = (await res.json()) as { status?: string; geocodingResults?: OlaGeocodeResult[] }
  cache[address] = { at: new Date().toISOString(), results: json.geocodingResults ?? [] }
  return cache[address].results
}

// ---------------------------------------------------------------------------
// Market list sources
// ---------------------------------------------------------------------------

interface DataGovRow {
  state?: string
  district?: string
  market?: string
}

export async function fetchMarketNames({
  apiKey,
  resourceId,
  state,
  districts,
  log = console.log,
}: {
  apiKey: string
  resourceId: string
  state: string
  districts: string[]
  log?: (msg: string) => void
}): Promise<MarketInput[]> {
  const seen = new Map<string, MarketInput>()

  for (const district of districts) {
    let offset = 0
    const limit = 1000
    let hasMore = true

    while (hasMore) {
      const url = new URL(`${DATA_GOV_BASE}/${resourceId}`)
      url.searchParams.set("api-key", apiKey)
      url.searchParams.set("format", "json")
      url.searchParams.set("limit", String(limit))
      url.searchParams.set("offset", String(offset))
      url.searchParams.set("filters[state]", state)
      url.searchParams.set("filters[district]", district)

      const res = await fetch(url, { signal: AbortSignal.timeout(30_000) })
      if (!res.ok) {
        log(`data.gov.in fetch failed for ${district} offset ${offset}: ${res.status}`)
        break
      }

      const json = (await res.json()) as { records?: DataGovRow[] }
      const rows = json.records ?? []
      if (!rows.length) break

      for (const row of rows) {
        if (!row.market) continue
        const key = `${normalizeText(row.market)}|${normalizeText(district)}`
        if (seen.has(key)) continue
        seen.set(key, { market: row.market, district, state: row.state ?? state })
      }

      offset += limit
      if (rows.length < limit) hasMore = false
    }
  }

  return [...seen.values()]
}

const marketsFileSchema = z
  .array(
    z
      .object({
        market: z.string().min(1).optional(),
        name: z.string().min(1).optional(),
        district: z.string().min(1),
        state: z.string().min(1).optional(),
      })
      .refine((v) => Boolean(v.market ?? v.name), {
        message: "each entry needs `market` (data.gov.in spelling) or `name`",
      })
  )
  .min(1)

function readMarketsFile(file: string, fallbackState: string | undefined): MarketInput[] {
  const raw = readFileSync(file, "utf8")
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch (err) {
    throw new Error(`${file} is not valid JSON: ${(err as Error).message}`)
  }
  const result = marketsFileSchema.safeParse(parsed)
  if (!result.success) {
    const detail = result.error.issues
      .map((i) => `  ${i.path.join(".") || "(root)"}: ${i.message}`)
      .join("\n")
    throw new Error(`${file} does not match the expected shape:\n${detail}`)
  }
  return result.data.map((entry) => ({
    market: entry.market ?? entry.name ?? "",
    district: entry.district,
    state: entry.state ?? fallbackState ?? "",
  }))
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

interface Options {
  input?: string
  out: string
  minScore: number
  limit: number
  refresh: boolean
}

function parseArgs(argv: string[]): Options {
  const options: Options = { out: DEFAULT_OUT, minScore: 0.75, limit: 0, refresh: false }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    const next = () => {
      const v = argv[++i]
      if (!v) throw new Error(`${arg} needs a value`)
      return v
    }
    switch (arg) {
      case "--input":
        options.input = next()
        break
      case "--out":
        options.out = next()
        break
      case "--min-score": {
        const v = Number(next())
        if (!Number.isFinite(v) || v < 0 || v > 1) throw new Error("--min-score must be 0..1")
        options.minScore = v
        break
      }
      case "--limit": {
        const v = Number(next())
        if (!Number.isInteger(v) || v <= 0) throw new Error("--limit must be a positive integer")
        options.limit = v
        break
      }
      case "--refresh":
        options.refresh = true
        break
      case "--help":
      case "-h":
        printUsage()
        process.exit(0)
        break
      default:
        throw new Error(`Unknown argument: ${arg}`)
    }
  }
  return options
}

function printUsage(): void {
  console.log(`Geocode mandi names with Ola Maps (writes a review file, never the DB).

  npm run geocode                            markets from data.gov.in (INGEST_STATE/INGEST_DISTRICTS)
  npm run geocode -- --input markets.json    explicit list
  npm run geocode -- --limit 10              stop after N markets
  npm run geocode -- --min-score 0.85        stricter accept threshold
  npm run geocode -- --refresh               ignore .geocode-cache.json
  npm run geocode -- --out some/file.json    output path

Required env: OLA_MAPS_API_KEY`)
}

export function buildQuery(input: MarketInput): string {
  // Ola geocoding only accepts English; the district keeps small-town matches
  // from jumping to a bigger town with a similar name.
  return [input.market, input.district, input.state, "India"]
    .map((p) => p.trim())
    .filter(Boolean)
    .join(", ")
}

export function formatOutcome(outcome: GeocodeOutcome): string {
  const coords =
    outcome.lat !== null && outcome.lng !== null
      ? `${outcome.lat.toFixed(4)}, ${outcome.lng.toFixed(4)}`
      : "—"
  const precision = outcome.precision ?? "—"
  return `${outcome.status.padEnd(9)} ${outcome.market} (${outcome.district})  ${coords}  ${precision.padEnd(8)} score=${outcome.score.toFixed(2)}`
}

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2))
  const apiKey = process.env.OLA_MAPS_API_KEY
  if (!apiKey) {
    console.error("Missing OLA_MAPS_API_KEY in the environment (.env.local).")
    process.exit(1)
  }

  const state = process.env.INGEST_STATE
  let markets: MarketInput[]

  if (options.input) {
    markets = readMarketsFile(options.input, state)
    console.log(`Read ${markets.length} markets from ${options.input}`)
  } else {
    const dataGovKey = process.env.DATA_GOV_API_KEY
    const resourceId = process.env.DATA_GOV_RESOURCE_ID
    const districtsRaw = process.env.INGEST_DISTRICTS
    if (!dataGovKey || !resourceId || !state || !districtsRaw) {
      console.error(
        "No --input file and data.gov.in env vars are incomplete.\n" +
          "Set DATA_GOV_API_KEY, DATA_GOV_RESOURCE_ID, INGEST_STATE, INGEST_DISTRICTS,\n" +
          "or pass --input markets.json with [{ market, district, state? }]."
      )
      process.exit(1)
    }
    const districts = districtsRaw.split(",").map((d) => d.trim()).filter(Boolean)
    markets = await fetchMarketNames({
      apiKey: dataGovKey,
      resourceId,
      state,
      districts,
    })
    console.log(`Found ${markets.length} distinct markets in ${state} (${districts.join(", ")})`)
  }

  if (!markets.length) {
    console.error("No markets to geocode.")
    process.exit(1)
  }
  if (options.limit) markets = markets.slice(0, options.limit)

  const cache = loadCache()
  const outcomes: GeocodeOutcome[] = []

  for (const [index, market] of markets.entries()) {
    const query = buildQuery(market)
    try {
      const results = await geocode(query, apiKey, cache, options.refresh)
      const { best, all } = pickBest(results, market)
      const status = decideStatus(best, options.minScore)
      outcomes.push({
        market: market.market,
        district: market.district,
        query,
        status,
        lat: best?.lat ?? null,
        lng: best?.lng ?? null,
        precision: best?.precision ?? null,
        score: best?.score ?? 0,
        formatted_address: best?.formatted_address ?? null,
        layer: best?.layer ?? [],
        place_id: best?.place_id ?? null,
        alternatives: all.slice(0, 5),
      })
    } catch (err) {
      if (err instanceof OlaAuthError) throw err
      outcomes.push({
        market: market.market,
        district: market.district,
        query,
        status: "unmatched",
        lat: null,
        lng: null,
        precision: null,
        score: 0,
        formatted_address: null,
        layer: [],
        place_id: null,
        alternatives: [],
        error: (err as Error).message,
      })
    }

    // Ola allows 2000 forward-geocode requests/minute; 250 ms keeps us far
    // below that while still geocoding a district in well under a minute.
    await sleep(250)
    if ((index + 1) % 25 === 0) saveCache(cache)
  }

  saveCache(cache)

  for (const outcome of outcomes) console.log(formatOutcome(outcome))

  const counts = {
    ok: outcomes.filter((o) => o.status === "ok").length,
    review: outcomes.filter((o) => o.status === "review").length,
    unmatched: outcomes.filter((o) => o.status === "unmatched").length,
  }

  mkdirSync(dirname(options.out), { recursive: true })
  writeFileSync(
    options.out,
    `${JSON.stringify(
      {
        _comment: [
          "Machine-generated by scripts/geocode-mandis.ts. NOT verified data.",
          "Review every entry before copying it into reference.json.",
          "status=ok means name+district matched at the confidence threshold;",
          "precision=town/district means the point is a centroid, not the mandi yard.",
          "Coordinates sourced from Ola Maps (API); see docs/data-notes.md for attribution.",
        ],
        generated_at: new Date().toISOString(),
        min_score: options.minScore,
        counts,
        results: outcomes,
      },
      null,
      2
    )}\n`,
    "utf8"
  )

  console.log(
    `\nok=${counts.ok} review=${counts.review} unmatched=${counts.unmatched} -> ${options.out}`
  )
  if (counts.review || counts.unmatched) {
    console.log(
      "Review the candidates file: open each entry, confirm the point is the mandi yard\n" +
        "(not the town centre), then copy accepted lat/lng into supabase/seed/reference.json."
    )
  }
}

const invokedDirectly =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href

if (invokedDirectly) {
  main().catch((err: unknown) => {
    if (err instanceof OlaAuthError) {
      console.error(
        `${err.message}\n\n` +
          "Check, in Krutrim Cloud -> Maps -> Credentials:\n" +
          "  1. the credential is Active and the key was copied in full (no trailing spaces)\n" +
          "  2. the key belongs to a project with Maps enabled\n" +
          "  3. the credential's domain whitelist is empty, or includes the calling server\n" +
          "Re-run once fixed; cached results are reused automatically."
      )
      process.exit(1)
    }
    console.error("Geocoding failed:", (err as Error).message)
    process.exit(1)
  })
}
