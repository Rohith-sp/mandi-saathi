import "server-only"

import { CALC_CONFIG } from "../calc/config"
import { kolkataDate } from "../calc/time"
import { maskPhone } from "../data/mask"
import { weatherWarningSms, type WeatherWarningDay } from "../sms/templates"
import type { Db } from "../supabase/service"

/**
 * FPO rain warnings: forecast from weather_daily (our DB only, never Open-Meteo), farmers of
 * one FPO in one region (district, optional taluk), one warning per FPO + region per IST day.
 * Callers pass `db` (RLS client for reads on the dashboard, service client in the send route
 * after the operator's FPO was checked) and `today` (no Date.now here).
 */

export const WARNING_WINDOW_DAYS = 7
const SEND_CONCURRENCY = 5
const PG_UNIQUE_VIOLATION = "23505"

export interface ForecastDay {
  date: string
  rainMm: number
  heavy: boolean
}

export interface RegionOption {
  district: string
  taluks: string[]
}

export interface DistrictForecast {
  district: string
  days: ForecastDay[]
}

type DbError = { code?: string } | null
type Row = Record<string, unknown>

// weather_alerts is newer than lib/supabase/types.ts (migration 0019), so it is typed here.
interface AlertsTable {
  select(cols: string): AlertsQuery
  insert(v: Row): { select(cols: string): { single(): Promise<{ data: { id: string } | null; error: DbError }> } }
  update(v: Row): { eq(c: string, v: string): Promise<{ error: DbError }> }
  delete(): { eq(c: string, v: string): Promise<{ error: DbError }> }
}
interface AlertsQuery {
  eq(c: string, v: string): AlertsQuery
  is(c: string, v: null): AlertsQuery
  maybeSingle(): Promise<{ data: Row | null; error: DbError }>
}
const alertsTable = (db: Db) => (db as unknown as { from(t: string): AlertsTable }).from("weather_alerts")

export function addDays(date: string, n: number): string {
  const [y, m, d] = date.split("-").map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}

export const isHeavy = (mm: number): boolean => mm >= CALC_CONFIG.HEAVY_RAIN_MM_PER_DAY

function toDays(rows: { date: string; rain_mm: number | string | null }[] | null): ForecastDay[] {
  return (rows ?? []).map((r) => {
    const rainMm = r.rain_mm === null ? 0 : Number(r.rain_mm)
    return { date: r.date, rainMm, heavy: isHeavy(rainMm) }
  })
}

/** Districts and taluks of this FPO's villages. */
export async function listRegions(db: Db, fpoId: string): Promise<RegionOption[]> {
  const { data, error } = await db.from("villages").select("district, taluk").eq("fpo_id", fpoId)
  if (error) throw error
  const byDistrict = new Map<string, Set<string>>()
  for (const v of data ?? []) {
    if (!v.district) continue
    const set = byDistrict.get(v.district) ?? new Set<string>()
    if (v.taluk) set.add(v.taluk)
    byDistrict.set(v.district, set)
  }
  return [...byDistrict.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([district, taluks]) => ({ district, taluks: [...taluks].sort() }))
}

/** Next WARNING_WINDOW_DAYS days of rain for each district, from weather_daily. */
export async function getDistrictForecasts(
  db: Db,
  districts: string[],
  today: Date
): Promise<DistrictForecast[]> {
  const from = kolkataDate(today)
  const to = addDays(from, WARNING_WINDOW_DAYS - 1)
  return Promise.all(
    districts.map(async (district) => {
      const { data, error } = await db
        .from("weather_daily")
        .select("date, rain_mm")
        .eq("district", district)
        .gte("date", from)
        .lte("date", to)
        .order("date")
      if (error) throw error
      return { district, days: toDays(data) }
    })
  )
}

interface Recipient {
  id: string
  phone: string
}

async function listRecipients(
  db: Db,
  fpoId: string,
  district: string,
  taluk: string | null
): Promise<Recipient[]> {
  let vq = db.from("villages").select("id").eq("fpo_id", fpoId).eq("district", district)
  if (taluk) vq = vq.eq("taluk", taluk)
  const { data: villages, error: vErr } = await vq
  if (vErr) throw vErr
  const villageIds = (villages ?? []).map((v) => v.id)
  if (villageIds.length === 0) return []
  const { data: farmers, error: fErr } = await db
    .from("farmers")
    .select("id, phone")
    .eq("fpo_id", fpoId)
    .in("village_id", villageIds)
  if (fErr) throw fErr
  return (farmers ?? []).filter((f): f is Recipient => Boolean(f.phone))
}

async function alreadySentToday(
  db: Db,
  fpoId: string,
  district: string,
  taluk: string | null,
  sentOn: string
): Promise<boolean> {
  let q = alertsTable(db)
    .select("id")
    .eq("fpo_id", fpoId)
    .eq("district", district)
    .eq("sent_on", sentOn)
  q = taluk ? q.eq("taluk", taluk) : q.is("taluk", null)
  const { data, error } = await q.maybeSingle()
  if (error) throw error
  return data !== null
}

export interface WarningPreview {
  district: string
  taluk: string | null
  heavyDays: WeatherWarningDay[]
  recipients: number
  /** Exact SMS text farmers get; null when no heavy rain is forecast. */
  body: string | null
  alreadySent: boolean
}

export async function previewWarning({
  db,
  fpoId,
  district,
  taluk,
  today,
}: {
  db: Db
  fpoId: string
  district: string
  taluk: string | null
  today: Date
}): Promise<WarningPreview> {
  const [forecast] = await getDistrictForecasts(db, [district], today)
  const heavyDays = forecast.days.filter((d) => d.heavy).map((d) => ({ date: d.date, rainMm: d.rainMm }))
  const [recipients, alreadySent] = await Promise.all([
    listRecipients(db, fpoId, district, taluk),
    alreadySentToday(db, fpoId, district, taluk, kolkataDate(today)),
  ])
  const body = heavyDays.length > 0 ? weatherWarningSms({ to: "", district, heavyDays }).body : null
  return { district, taluk, heavyDays, recipients: recipients.length, body, alreadySent }
}

export type SendFn = (args: { to: string; body: string; farmerId: string }) => Promise<{ queued: boolean }>

export type SendWarningResult =
  | { ok: true; recipients: number; sent: number; failed: number }
  | { ok: false; error: "no_heavy_rain" | "no_recipients" | "already_sent" | "all_failed" }

/**
 * Send the warning. The weather_alerts row is claimed first (unique per FPO, region, IST
 * day), so a double click or a second operator cannot send twice. One failed SMS does not
 * stop the rest; if every SMS fails the claim is released so the operator can retry.
 * The caller must already have verified that `fpoId` is the signed-in, non-read-only
 * operator's FPO and passes a service-role `db`.
 */
export async function sendWarning({
  db,
  fpoId,
  userId,
  district,
  taluk,
  today,
  send,
}: {
  db: Db
  fpoId: string
  userId: string
  district: string
  taluk: string | null
  today: Date
  send: SendFn
}): Promise<SendWarningResult> {
  const [forecast] = await getDistrictForecasts(db, [district], today)
  const heavyDays = forecast.days.filter((d) => d.heavy).map((d) => ({ date: d.date, rainMm: d.rainMm }))
  if (heavyDays.length === 0) return { ok: false, error: "no_heavy_rain" }

  const recipients = await listRecipients(db, fpoId, district, taluk)
  if (recipients.length === 0) return { ok: false, error: "no_recipients" }

  const { data: claim, error: claimError } = await alertsTable(db)
    .insert({
      fpo_id: fpoId,
      district,
      taluk,
      sent_on: kolkataDate(today),
      recipients: 0,
      created_by: userId,
    })
    .select("id")
    .single()
  if (claimError?.code === PG_UNIQUE_VIOLATION) return { ok: false, error: "already_sent" }
  if (claimError || !claim) throw claimError ?? new Error("claim_failed")

  let sent = 0
  let failed = 0
  for (let i = 0; i < recipients.length; i += SEND_CONCURRENCY) {
    const results = await Promise.all(
      recipients.slice(i, i + SEND_CONCURRENCY).map(async (r) => {
        const body = weatherWarningSms({ to: r.phone, district, heavyDays }).body
        try {
          return (await send({ to: r.phone, body, farmerId: r.id })).queued
        } catch (err) {
          console.error(`weather warning to ${maskPhone(r.phone)} threw: ${err instanceof Error ? err.name : "unknown"}`)
          return false
        }
      })
    )
    for (const queued of results) {
      if (queued) sent++
      else failed++
    }
  }

  if (sent === 0) {
    await alertsTable(db).delete().eq("id", claim.id)
    return { ok: false, error: "all_failed" }
  }
  await alertsTable(db).update({ recipients: sent }).eq("id", claim.id)
  return { ok: true, recipients: recipients.length, sent, failed }
}
