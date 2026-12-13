import fs from "node:fs"
import { createServiceClient } from "../lib/supabase/service"
import { chunk } from "../lib/ingest/clean"
import { UPSERT_CHUNK_SIZE } from "../lib/calc/config"
import { kolkataDate } from "../lib/calc/time"
import { addDaysIso, districtPoints, parseOpenMeteo, type DistrictPoint, type WeatherDay } from "../lib/ingest/weather"

/**
 * Daily rain / temperature per district from Open-Meteo (no key) into weather_daily.
 * Run from the laptop ingest timer; never called during a request (invariant 8).
 *
 *   npm run weather                      incremental: archive since last confirmed day, plus 16-day forecast
 *   WEATHER_FROM=2010-01-01 npm run weather   force a start date for the archive
 *
 * Districts and points: the mandis in supabase/seed/mandi-candidates.json (mean of each
 * district's mandi coordinates). Archive covers up to 3 days ago; the forecast API fills
 * the rest and is flagged is_forecast until the archive overwrites it.
 */

const ARCHIVE = "https://archive-api.open-meteo.com/v1/archive"
const FORECAST = "https://api.open-meteo.com/v1/forecast"
const DAILY = "precipitation_sum,temperature_2m_max,temperature_2m_min"
const DEFAULT_FROM = "2010-01-01" // price history starts ~2010
const ARCHIVE_LAG_DAYS = 3
const CHUNK_DAYS = 3 * 366
const RETRIES = 3

type Supabase = ReturnType<typeof createServiceClient>

async function getJson(url: string): Promise<unknown> {
  let last: unknown
  for (let a = 0; a <= RETRIES; a++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(30_000) })
      if (res.status === 429) {
        await new Promise((r) => setTimeout(r, 20_000 * (a + 1)))
        continue
      }
      if (!res.ok) throw new Error(`open-meteo ${res.status}`)
      return await res.json()
    } catch (e) {
      last = e
      await new Promise((r) => setTimeout(r, 2_000 * (a + 1)))
    }
  }
  throw new Error(`open-meteo failed: ${(last as Error).message}`)
}

function url(base: string, p: DistrictPoint, extra: Record<string, string>): string {
  const u = new URL(base)
  u.searchParams.set("latitude", String(p.lat))
  u.searchParams.set("longitude", String(p.lng))
  u.searchParams.set("daily", DAILY)
  u.searchParams.set("timezone", "Asia/Kolkata")
  for (const [k, v] of Object.entries(extra)) u.searchParams.set(k, v)
  return u.toString()
}

export async function ingestWeather({
  supabase,
  points,
  today,
  from,
  log = console.log,
}: {
  supabase: Supabase
  points: DistrictPoint[]
  today: string
  from?: string
  log?: (m: string) => void
}): Promise<{ upserted: number; failures: string[] }> {
  let upserted = 0
  const failures: string[] = []
  const archiveEnd = addDaysIso(today, -ARCHIVE_LAG_DAYS)

  for (const p of points) {
    const rows = new Map<string, WeatherDay & { isForecast: boolean }>()
    try {
      // Where does confirmed data stop for this district?
      let start = from
      if (!start) {
        const { data, error } = await supabase
          .from("weather_daily")
          .select("date")
          .eq("district", p.district)
          .eq("is_forecast", false)
          .order("date", { ascending: false })
          .limit(1)
        if (error) throw error
        start = data?.[0] ? addDaysIso(data[0].date, -7) : DEFAULT_FROM
      }
      for (let s = start; s <= archiveEnd; ) {
        const e = addDaysIso(s, CHUNK_DAYS) < archiveEnd ? addDaysIso(s, CHUNK_DAYS) : archiveEnd
        const body = await getJson(url(ARCHIVE, p, { start_date: s, end_date: e }))
        for (const d of parseOpenMeteo(body)) rows.set(d.date, { ...d, isForecast: false })
        s = addDaysIso(e, 1)
      }
      const fc = parseOpenMeteo(await getJson(url(FORECAST, p, { past_days: "7", forecast_days: "16" })))
      for (const d of fc) {
        if (!rows.has(d.date)) rows.set(d.date, { ...d, isForecast: d.date >= today })
      }
    } catch (err) {
      failures.push(`${p.district}: ${(err as Error).message}`)
      continue
    }
    const payload = [...rows.values()]
      .filter((r) => r.rainMm !== null || r.tmaxC !== null)
      .map((r) => ({
        district: p.district,
        date: r.date,
        rain_mm: r.rainMm,
        tmax_c: r.tmaxC,
        tmin_c: r.tminC,
        is_forecast: r.isForecast,
        source: "open-meteo",
        fetched_at: new Date().toISOString(),
      }))
    for (const batch of chunk(payload, UPSERT_CHUNK_SIZE)) {
      const { error } = await supabase.from("weather_daily").upsert(batch, { onConflict: "district,date" })
      if (error) {
        failures.push(`${p.district}: ${error.message}`)
        break
      }
      upserted += batch.length
    }
    log(`weather ${p.district}: ${payload.length} days`)
  }
  log(`Weather complete: upserted=${upserted} failures=${failures.length}`)
  return { upserted, failures }
}

if (require.main === module) {
  const file = process.env.MANDI_CANDIDATES ?? "supabase/seed/mandi-candidates.json"
  const candidates = JSON.parse(fs.readFileSync(file, "utf8")) as {
    district: string
    status: string
    lat: number | null
    lng: number | null
  }[]
  const points = districtPoints(candidates.filter((c) => c.status === "ok"))
  ingestWeather({
    supabase: createServiceClient(),
    points,
    today: kolkataDate(new Date()),
    from: process.env.WEATHER_FROM || undefined,
  })
    .then((r) => {
      if (r.failures.length) {
        console.error(`Weather failures: ${r.failures.join("; ")}`)
        process.exit(1)
      }
    })
    .catch((err) => {
      console.error("Weather ingest failed:", err.message)
      process.exit(1)
    })
}
