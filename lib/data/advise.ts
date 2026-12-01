import "server-only"

import type { createServiceClient } from "../supabase/server"

/**
 * Data access for /api/advise. Reads only our own Supabase database.
 * No data.gov.in or Open-Meteo calls here.
 *
 * Functions query Supabase and return typed rows. Business logic lives in
 * lib/calc. Spatial work happens in SQL functions (migration 0005).
 */

type Db = ReturnType<typeof createServiceClient>

export interface VillageRow {
  id: string
  name: string
  district: string
  location: { lat: number; lng: number } | null
  fpo_id: string | null
}

export interface MandiPriceRow {
  mandi_id: string
  mandi_name: string
  district: string
  crop_id: string
  price_date: string
  modal_price: number
  price_age_days: number
  commission_pct: number | null
  distance_km: number
}

export interface ForecastRow {
  r10: number
  r50: number
  r90: number
  years_of_data: number
}

export interface OpenRequest {
  id: string
  quantity_qtl: number
  location: { lat: number; lng: number } | null
  sale_week: string
}

/** Mandi prices plus the nearest (local) mandi's forecast, from one query. */
export interface PricesWithForecast {
  prices: MandiPriceRow[]
  /** Forecast for prices[0] (nearest mandi), or null. */
  localForecast: ForecastRow | null
}

// ---------------------------------------------------------------------------
// Raw RPC row shapes (migration 0005; not yet in generated types)
// TODO: regenerate types after applying 0005
// ---------------------------------------------------------------------------

interface ResolveVillageRpcRow {
  id: string
  name: string
  district: string
  fpo_id: string | null
  lat: number | string | null
  lng: number | string | null
}

interface PricesWithForecastRpcRow {
  mandi_id: string
  mandi_name: string
  district: string
  crop_id: string
  price_date: string
  modal_price: number | string
  price_age_days: number | string
  commission_pct: number | string | null
  distance_km: number | string
  r10: number | string | null
  r50: number | string | null
  r90: number | string | null
  years_of_data: number | string | null
}

interface OpenRequestsNearRpcRow {
  id: string
  quantity_qtl: number | string
  sale_week: string
  lat: number | string | null
  lng: number | string | null
}

function toLocation(
  lat: number | string | null,
  lng: number | string | null
): { lat: number; lng: number } | null {
  if (lat === null || lng === null) return null
  const latNum = Number(lat)
  const lngNum = Number(lng)
  return Number.isFinite(latNum) && Number.isFinite(lngNum) ? { lat: latNum, lng: lngNum } : null
}

/**
 * Resolve a village by name in one round trip: exact case-insensitive match,
 * then case-insensitive substring match. Returns null if not found.
 */
export async function resolveVillage({
  supabase,
  villageName,
}: {
  supabase: Db
  villageName: string
}): Promise<VillageRow | null> {
  const { data, error } = await supabase.rpc("resolve_village", { p_name: villageName })
  if (error) throw error
  // TODO: regenerate types after applying 0005
  const row = ((data ?? []) as ResolveVillageRpcRow[])[0]
  if (!row) return null
  return {
    id: row.id,
    name: row.name,
    district: row.district,
    location: toLocation(row.lat, row.lng),
    fpo_id: row.fpo_id,
  }
}

/**
 * Non-stale mandi prices within maxDistanceKm (nearest first) plus the
 * forecast for the nearest mandi, in one round trip.
 */
export async function loadPricesWithForecast({
  supabase,
  cropId,
  lat,
  lng,
  maxDistanceKm,
  staleDays,
  isoWeek,
  horizonWeeks,
}: {
  supabase: Db
  cropId: string
  lat: number
  lng: number
  maxDistanceKm: number
  staleDays: number
  isoWeek: number
  horizonWeeks: number
}): Promise<PricesWithForecast> {
  const { data, error } = await supabase.rpc("mandi_prices_with_forecast", {
    p_crop_id: cropId,
    p_lat: lat,
    p_lng: lng,
    p_max_km: maxDistanceKm,
    p_stale_days: staleDays,
    p_iso_week: isoWeek,
    p_horizon_weeks: horizonWeeks,
  })
  if (error) throw error
  // TODO: regenerate types after applying 0005
  const rows = (data ?? []) as PricesWithForecastRpcRow[]
  const prices: MandiPriceRow[] = rows
    .map((row) => ({
      mandi_id: row.mandi_id,
      mandi_name: row.mandi_name,
      district: row.district,
      crop_id: row.crop_id,
      price_date: row.price_date,
      modal_price: Number(row.modal_price),
      price_age_days: Number(row.price_age_days),
      commission_pct: row.commission_pct === null ? null : Number(row.commission_pct),
      distance_km: Number(row.distance_km),
    }))
    .sort((a, b) => a.distance_km - b.distance_km)

  const local = prices[0]
  const localRow = local ? rows.find((r) => r.mandi_id === local.mandi_id) : undefined
  const localForecast: ForecastRow | null =
    localRow &&
    localRow.r10 !== null &&
    localRow.r50 !== null &&
    localRow.r90 !== null &&
    localRow.years_of_data !== null
      ? {
          r10: Number(localRow.r10),
          r50: Number(localRow.r50),
          r90: Number(localRow.r90),
          years_of_data: Number(localRow.years_of_data),
        }
      : null

  return { prices, localForecast }
}

/**
 * Open sale requests (pool_interest not false, status open) for the same crop
 * and sale week within radiusKm (straight line) of a point. Uses the gist
 * index via st_dwithin. excludeCallId skips earlier attempts of this call.
 */
export async function loadOpenRequestsForPool({
  supabase,
  cropId,
  saleWeek,
  lat,
  lng,
  radiusKm,
  excludeCallId,
}: {
  supabase: Db
  cropId: string
  saleWeek: string
  lat: number
  lng: number
  radiusKm: number
  excludeCallId?: string | null
}): Promise<OpenRequest[]> {
  const { data, error } = await supabase.rpc("open_requests_near", {
    p_crop_id: cropId,
    p_sale_week: saleWeek,
    p_lat: lat,
    p_lng: lng,
    p_radius_km: radiusKm,
    p_exclude_call_id: excludeCallId ?? null,
  })
  if (error) throw error
  // TODO: regenerate types after applying 0005
  return ((data ?? []) as OpenRequestsNearRpcRow[]).map((row) => ({
    id: row.id,
    quantity_qtl: Number(row.quantity_qtl),
    location: toLocation(row.lat, row.lng),
    sale_week: row.sale_week,
  }))
}

/**
 * Save a sale request with computed options under a caller-chosen id.
 * With a call_id, upserts on call_id so Bolna retries do not duplicate rows.
 */
export async function saveSaleRequest({
  supabase,
  id,
  farmerId,
  fpoId,
  callId,
  cropId,
  quantityQtls,
  debtRupees,
  lat,
  lng,
  saleWeek,
  options,
}: {
  supabase: Db
  id: string
  farmerId: string
  fpoId: string | null
  callId: string | null
  cropId: string
  quantityQtls: number
  debtRupees: number
  lat: number
  lng: number
  saleWeek: string
  options: object
}): Promise<void> {
  const row = {
    id,
    farmer_id: farmerId,
    fpo_id: fpoId,
    call_id: callId,
    crop_id: cropId,
    quantity_qtl: quantityQtls,
    debt_rupees: debtRupees,
    location: point(lat, lng),
    sale_week: saleWeek,
    options,
    pool_interest: null,
    status: "open",
  }
  const { error } = callId
    ? await supabase.from("sale_requests").upsert(row, { onConflict: "call_id" })
    : await supabase.from("sale_requests").insert(row)
  if (error) throw error
}

/** EWKT point, same form as scripts/seed.ts. */
function point(lat: number, lng: number): string {
  return `SRID=4326;POINT(${lng} ${lat})`
}

/**
 * Upsert a farmer by phone in one round trip. Returns the farmer id.
 * village_id / fpo_id are only sent when non-null, so an existing farmer's
 * values are never cleared by a call whose village has no FPO.
 */
export async function upsertFarmer({
  supabase,
  phone,
  villageId,
  fpoId,
}: {
  supabase: Db
  phone: string
  villageId: string | null
  fpoId: string | null
}): Promise<string> {
  const payload: { phone: string; village_id?: string; fpo_id?: string } = { phone }
  if (villageId !== null) payload.village_id = villageId
  if (fpoId !== null) payload.fpo_id = fpoId
  const { data, error } = await supabase
    .from("farmers")
    .upsert(payload, { onConflict: "phone" })
    .select("id")
    .single()
  if (error) throw error
  return (data as { id: string }).id
}
