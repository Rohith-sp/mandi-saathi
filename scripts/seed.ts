import { createServiceClient } from "../lib/supabase/service"
import { UPSERT_CHUNK_SIZE } from "../lib/calc/config"
import { chunk } from "../lib/ingest/clean"

/**
 * Seed reference data structure.
 *
 * This file provides idempotent upsert helpers for reference tables
 * (crops, fpos, operators, villages, mandis, warehouses). It does NOT
 * insert any random or invented data — real mandi names, coordinates,
 * and CSVs must be supplied by the user (see T0.3 in docs/TASKS.md).
 *
 * Mandi names must match data.gov.in `market` strings exactly.
 * Real coordinates must be looked up from OpenStreetMap / Google Maps.
 */

export interface SeedVillage {
  /** Stable id from the source (census2011:<code>, soi:<id>, hq:..., manual:...). Migration 0007. */
  source_id?: string
  name: string
  name_kn?: string
  taluk?: string
  district: string
  lat: number
  lng: number
  fpo_id?: string
}

export interface SeedMandi {
  name: string // must match data.gov.in "market" exactly
  district: string
  lat: number
  lng: number
  commission_pct?: number
}

export interface SeedWarehouse {
  name: string
  lat: number
  lng: number
  wdra_registered?: boolean
  charge_per_qtl_month?: number
  capacity_qtl?: number
}

export interface SeedFPO {
  name: string
  district: string
}

/** Keep the first item per key; log later duplicates (they would make a batch upsert fail). */
function dedupeBy<T>(items: T[], key: (t: T) => string, label: string, log: (m: string) => void): T[] {
  const seen = new Map<string, T>()
  for (const it of items) {
    const k = key(it)
    if (seen.has(k)) {
      log(`Duplicate ${label} skipped: ${k}`)
      continue
    }
    seen.set(k, it)
  }
  return [...seen.values()]
}

function point(lat: number, lng: number): string {
  // PostgREST casts text input with the type's input function; geography
  // accepts EWKT. (A GeoJSON object is not accepted on insert.)
  return `SRID=4326;POINT(${lng} ${lat})`
}

export async function seedReferenceData({
  supabase,
  fpo,
  villages = [],
  mandis = [],
  warehouses = [],
  log = console.log,
}: {
  supabase: ReturnType<typeof createServiceClient>
  fpo: SeedFPO
  villages?: SeedVillage[]
  mandis?: SeedMandi[]
  warehouses?: SeedWarehouse[]
  log?: (msg: string) => void
}): Promise<{ fpoId: string; villages: number; mandis: number; warehouses: number }> {
  // Upsert FPO by name + district (idempotent)
  const { data: existingFpo, error: fpoError } = await supabase
    .from("fpos")
    .select("id")
    .eq("name", fpo.name)
    .eq("district", fpo.district)
    .maybeSingle()
  if (fpoError) throw fpoError

  let fpoId: string
  if (existingFpo) {
    fpoId = existingFpo.id
    log(`FPO already exists: ${fpo.name} (${fpoId})`)
  } else {
    const { data: inserted, error: insertError } = await supabase
      .from("fpos")
      .insert({ name: fpo.name, district: fpo.district })
      .select("id")
      .single()
    if (insertError) throw insertError
    fpoId = inserted.id
    log(`FPO created: ${fpo.name} (${fpoId})`)
  }

  async function batchUpsert<R>(
    label: string,
    rows: R[],
    upsert: (batch: R[]) => PromiseLike<{ error: { message: string } | null }>
  ): Promise<number> {
    let count = 0
    for (const batch of chunk(rows, UPSERT_CHUNK_SIZE)) {
      const { error } = await upsert(batch)
      if (error) {
        log(`${label} batch upsert failed (${batch.length} rows): ${error.message}`)
        continue
      }
      count += batch.length
    }
    return count
  }

  // Names repeat inside a district, so the key is the source id (migration 0007).
  const villageKey = (v: SeedVillage) => v.source_id ?? `manual:${v.district.toLowerCase()}:${v.name.toLowerCase()}`
  const villageRows = dedupeBy(villages, villageKey, "village", log).map((v) => ({
    source_id: villageKey(v),
    name: v.name,
    name_kn: v.name_kn ?? null,
    taluk: v.taluk ?? null,
    district: v.district,
    location: point(v.lat, v.lng),
    fpo_id: fpoId,
  }))
  const villageCount = await batchUpsert("villages", villageRows, (b) =>
    supabase.from("villages").upsert(b, { onConflict: "source_id" })
  )

  const mandiRows = dedupeBy(mandis, (m) => `${m.name}|${m.district}`, "mandi", log).map(
    (m) => ({
      name: m.name,
      district: m.district,
      location: point(m.lat, m.lng),
      commission_pct: m.commission_pct ?? null,
    })
  )
  const mandiCount = await batchUpsert("mandis", mandiRows, (b) =>
    supabase.from("mandis").upsert(b, { onConflict: "name,district" })
  )

  const warehouseRows = dedupeBy(warehouses, (w) => w.name, "warehouse", log).map((w) => ({
    name: w.name,
    location: point(w.lat, w.lng),
    wdra_registered: w.wdra_registered ?? false,
    charge_per_qtl_month: w.charge_per_qtl_month ?? null,
    capacity_qtl: w.capacity_qtl ?? null,
  }))
  const warehouseCount = await batchUpsert("warehouses", warehouseRows, (b) =>
    supabase.from("warehouses").upsert(b, { onConflict: "name" })
  )

  log(`Seed complete: fpo=${fpoId} villages=${villageCount} mandis=${mandiCount} warehouses=${warehouseCount}`)
  return { fpoId, villages: villageCount, mandis: mandiCount, warehouses: warehouseCount }
}

if (require.main === module) {
  console.error(
    "seed.ts is a library. Import seedReferenceData and call it with real data from T0.3."
  )
  process.exit(1)
}
