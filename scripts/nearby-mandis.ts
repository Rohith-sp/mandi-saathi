import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname } from "node:path"
import { CALC_CONFIG } from "../lib/calc/config"
import { foldMarkets, minRoadKm, type FeedMarket } from "../lib/ingest/nearby"

/**
 * T4.2: find every APMC within FAR_MANDI_MAX_KM road km of the Kolar-area villages that
 * reports the pilot crops, using only the data.gov.in feed (names) and Ola geocoding (points).
 *
 *   npm run nearby -- discover [--days 30] [--states "Karnataka,Andhra Pradesh"]
 *       -> data/geo/nearby-markets.json + data/geo/nearby-geocode-input.json
 *   npm run geocode -- --input data/geo/nearby-geocode-input.json --out data/geo/nearby-geocoded.json
 *   npm run nearby -- select
 *       merges markets within range (geocode status "ok") into supabase/seed/mandi-candidates.json
 *       and writes data/geo/nearby-selected.json (state per market, used by `history`)
 *   npm run nearby -- history
 *       -> data/backfill/datagov-nearby-<crop>.csv for the selected markets (all years)
 *   npm run seed -- --mandis supabase/seed/mandi-candidates.json ; npm run backfill
 *
 * Never invents names or coordinates. Rerunnable: each feed page is cached in data/geo/nearby/.
 * Add AP markets to the ingest with INGEST_DISTRICTS="Kolar,Chikkaballapur,Andhra Pradesh/Chittor,...".
 */

const BASE = "https://api.data.gov.in/resource"
const CACHE = "data/geo/nearby"
const MARKETS_OUT = "data/geo/nearby-markets.json"
const GEOCODE_IN = "data/geo/nearby-geocode-input.json"
const GEOCODED = "data/geo/nearby-geocoded.json"
const SELECTED = "data/geo/nearby-selected.json"
const CANDIDATES = "supabase/seed/mandi-candidates.json"
const VILLAGES = "data/seed/villages.json"
// Exact commodity spellings the history feed filters on (case-sensitive), and our crop ids.
const COMMODITIES: Record<string, string> = {
  Tomato: "tomato",
  "Ragi(Finger Millet)": "ragi",
  Mango: "mango",
}
const PAGE = 100

const key = process.env.DATA_GOV_API_KEY
const historyId = process.env.DATA_GOV_HISTORY_RESOURCE_ID

function writeJson(path: string, v: unknown) {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, JSON.stringify(v, null, 2) + "\n")
}

async function page(params: Record<string, string>, offset: number): Promise<Record<string, string>[]> {
  if (!key || !historyId) throw new Error("Set DATA_GOV_API_KEY and DATA_GOV_HISTORY_RESOURCE_ID")
  const u = new URL(`${BASE}/${historyId}`)
  u.searchParams.set("api-key", key)
  u.searchParams.set("format", "json")
  u.searchParams.set("limit", String(PAGE))
  u.searchParams.set("offset", String(offset))
  for (const [k, v] of Object.entries(params)) u.searchParams.set(`filters[${k}]`, v)
  let last: unknown
  for (let a = 1; a <= 4; a++) {
    try {
      const res = await fetch(u, { signal: AbortSignal.timeout(30_000) })
      if (res.status === 429) {
        await new Promise((r) => setTimeout(r, 20_000 * a))
        continue
      }
      if (!res.ok) throw new Error(`data.gov.in ${res.status}`)
      return ((await res.json()) as { records?: Record<string, string>[] }).records ?? []
    } catch (e) {
      last = e
      await new Promise((r) => setTimeout(r, 2_000 * a))
    }
  }
  throw new Error(`data.gov.in failed: ${(last as Error).message}`)
}

/** Cached page: the file name encodes every non-word character so spellings never collide. */
async function cachedPage(params: Record<string, string>, offset: number) {
  const name = `${Object.values(params).join("-")}-${offset}`.replace(/[^\w-]/g, (c) => `_${c.charCodeAt(0).toString(16)}`)
  const file = `${CACHE}/${name}.json`
  if (existsSync(file)) return JSON.parse(readFileSync(file, "utf8")) as Record<string, string>[]
  const rows = await page(params, offset)
  writeJson(file, rows)
  return rows
}

function ddmmyyyy(back: number): string {
  const iso = new Date(Date.now() - back * 86_400_000).toISOString().slice(0, 10)
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`
}

async function discover(days: number, states: string[]) {
  const hits: { state: string; district: string; market: string; crop: string }[] = []
  for (const state of states)
    for (const [commodity, crop] of Object.entries(COMMODITIES))
      for (let back = 1; back <= days; back++) {
        const date = ddmmyyyy(back)
        for (let offset = 0; ; offset += PAGE) {
          const rows = await cachedPage({ State: state, Commodity: commodity, Arrival_Date: date }, offset)
          for (const r of rows) hits.push({ state, district: r.District, market: r.Market, crop })
          if (rows.length < PAGE) break
        }
      }
  const markets = foldMarkets(hits)
  writeJson(MARKETS_OUT, markets)
  const have = existsSync(CANDIDATES)
    ? new Set((JSON.parse(readFileSync(CANDIDATES, "utf8")) as { market: string }[]).map((c) => c.market.toLowerCase()))
    : new Set<string>()
  const todo = markets.filter((m) => !have.has(m.market.toLowerCase()))
  writeJson(GEOCODE_IN, todo.map((m) => ({ market: m.market, district: m.district, state: m.state })))
  console.log(`${markets.length} markets reported our crops in the last ${days} days; ${todo.length} not yet mapped -> ${GEOCODE_IN}`)
}

interface Geocoded {
  market: string
  district: string
  status: string
  lat: number | null
  lng: number | null
  precision: string | null
  score: number
  formatted_address: string | null
}

function select() {
  const villages = JSON.parse(readFileSync(VILLAGES, "utf8")) as { lat: number; lng: number }[]
  const feed = JSON.parse(readFileSync(MARKETS_OUT, "utf8")) as FeedMarket[]
  const geo = JSON.parse(readFileSync(GEOCODED, "utf8")) as Geocoded[] | { results: Geocoded[] }
  const rows = Array.isArray(geo) ? geo : geo.results
  const cands = JSON.parse(readFileSync(CANDIDATES, "utf8")) as Record<string, unknown>[]
  const have = new Set(cands.map((c) => `${String(c.market).toLowerCase()}|${String(c.district).toLowerCase()}`))
  const selected: (FeedMarket & { roadKm: number })[] = []
  for (const g of rows) {
    const f = feed.find((m) => m.market === g.market && m.district === g.district)
    if (!f) continue
    if (g.lat === null || g.lng === null) {
      console.log(`  unmatched  ${g.market} (${g.district}, ${f.state})`)
      continue
    }
    const roadKm = minRoadKm({ lat: g.lat, lng: g.lng }, villages, CALC_CONFIG.ROAD_FACTOR)
    const inRange = roadKm <= CALC_CONFIG.FAR_MANDI_MAX_KM
    console.log(
      `  ${inRange ? (g.status === "ok" ? "ADD   " : "REVIEW") : "out   "} ${g.market} (${g.district}, ${f.state}) ${roadKm.toFixed(0)} km  ${g.precision}/${g.score} ${f.crops.join(",")} ${g.formatted_address ?? ""}`
    )
    if (!inRange || g.status !== "ok") continue
    selected.push({ ...f, roadKm })
    const k = `${g.market.toLowerCase()}|${g.district.toLowerCase()}`
    if (have.has(k)) continue
    cands.push({
      market: g.market,
      district: g.district,
      census_district: null,
      status: "ok",
      precision: g.precision,
      lat: g.lat,
      lng: g.lng,
      matchedName: g.formatted_address,
      source: `ola-geocode (${f.state})`,
      score: g.score,
      notes: [`${f.state}; ${roadKm.toFixed(0)} road km (est.) from nearest Kolar village; reports ${f.crops.join("/")}`],
    })
  }
  writeJson(CANDIDATES, cands)
  writeJson(SELECTED, selected)
  console.log(`${selected.length} markets in range with ok geocode; candidates file now ${cands.length}`)
}

async function history() {
  const selected = JSON.parse(readFileSync(SELECTED, "utf8")) as FeedMarket[]
  const lines = new Map<string, string[]>()
  const cell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)
  for (const m of selected)
    for (const [commodity, crop] of Object.entries(COMMODITIES)) {
      if (!m.crops.includes(crop)) continue
      for (let offset = 0; ; offset += PAGE) {
        const rows = await cachedPage(
          { State: m.state, District: m.district, Market: m.market, Commodity: commodity },
          offset
        )
        for (const r of rows) {
          const l = lines.get(crop) ?? []
          l.push([m.market, m.district, r.Commodity, r.Arrival_Date, r.Min_Price, r.Max_Price, r.Modal_Price].map(cell).join(","))
          lines.set(crop, l)
        }
        process.stdout.write(`\r  ${m.market} / ${commodity}: ${offset + rows.length}`)
        if (rows.length < PAGE) break
      }
      process.stdout.write("\n")
    }
  for (const [crop, l] of lines) {
    const file = `data/backfill/datagov-nearby-${crop}.csv`
    writeFileSync(file, ["market,district,commodity,arrival_date,min_price,max_price,modal_price", ...l].join("\n") + "\n")
    console.log(`wrote ${file}: ${l.length} rows`)
  }
}

const [cmd, ...rest] = process.argv.slice(2)
const arg = (n: string, d: string) => rest[rest.indexOf(n) + 1] && rest.includes(n) ? rest[rest.indexOf(n) + 1] : d
const run = async () => {
  if (cmd === "discover") return discover(Number(arg("--days", "30")), arg("--states", "Karnataka,Andhra Pradesh").split(",").map((s) => s.trim()))
  if (cmd === "select") return select()
  if (cmd === "history") return history()
  throw new Error("usage: npm run nearby -- discover | select | history")
}
run().catch((e) => {
  console.error(e.message)
  process.exit(1)
})
