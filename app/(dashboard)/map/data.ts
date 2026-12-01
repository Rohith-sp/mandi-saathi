import "server-only"

import { getRequestClient } from "@/lib/supabase/server"

export interface MapPoint {
  id: string
  label: string
  lat: number
  lng: number
  /** Village: "N open, X qtl". Mandi: district. */
  detail: string
}

/** Parse a PostGIS point from GeoJSON or (E)WKB hex. Null when unreadable. */
export function parsePoint(loc: unknown): { lat: number; lng: number } | null {
  if (!loc) return null
  if (typeof loc === "object") {
    const c = (loc as { coordinates?: unknown }).coordinates
    if (Array.isArray(c) && c.length >= 2) return valid(Number(c[1]), Number(c[0]))
    return null
  }
  if (typeof loc !== "string" || !/^[0-9a-fA-F]+$/.test(loc) || loc.length < 42) return null
  const buf = Buffer.from(loc, "hex")
  const le = buf[0] === 1
  const type = le ? buf.readUInt32LE(1) : buf.readUInt32BE(1)
  const hasSrid = (type & 0x20000000) !== 0
  const off = 5 + (hasSrid ? 4 : 0)
  if (buf.length < off + 16) return null
  const x = le ? buf.readDoubleLE(off) : buf.readDoubleBE(off)
  const y = le ? buf.readDoubleLE(off + 8) : buf.readDoubleBE(off + 8)
  return valid(y, x)
}

function valid(lat: number, lng: number) {
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180
    ? { lat, lng }
    : null
}

type Emb<T> = T | T[] | null | undefined
const first = <T,>(v: Emb<T>): T | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null))

/** Open requests aggregated per village. No farmer ids, phones or names. */
export async function listVillagePoints(fpoId: string, limit: number): Promise<MapPoint[]> {
  const supabase = await getRequestClient()
  const { data, error } = await supabase
    .from("sale_requests")
    .select("quantity_qtl, farmers (villages (id, name, location))")
    .eq("fpo_id", fpoId)
    .eq("status", "open")
    .order("created_at", { ascending: false })
    .limit(limit)
  if (error) throw error
  const agg = new Map<string, MapPoint & { n: number; qtl: number }>()
  for (const row of (data ?? []) as unknown as {
    quantity_qtl: number
    farmers: Emb<{ villages: Emb<{ id: string; name: string; location: unknown }> }>
  }[]) {
    const v = first(first(row.farmers)?.villages)
    const pt = v ? parsePoint(v.location) : null
    if (!v || !pt) continue
    const cur = agg.get(v.id) ?? { id: v.id, label: v.name, ...pt, detail: "", n: 0, qtl: 0 }
    cur.n += 1
    cur.qtl += Number(row.quantity_qtl)
    agg.set(v.id, cur)
  }
  return [...agg.values()].map(({ n, qtl, ...p }) => ({ ...p, detail: `${n} open, ${qtl} qtl` }))
}

export async function listMandiPoints(): Promise<MapPoint[]> {
  const supabase = await getRequestClient()
  const { data, error } = await supabase.from("mandis").select("id, name, district, location")
  if (error) return []
  const out: MapPoint[] = []
  for (const m of (data ?? []) as { id: string; name: string; district: string; location: unknown }[]) {
    const pt = parsePoint(m.location)
    if (pt) out.push({ id: m.id, label: m.name, ...pt, detail: m.district })
  }
  return out
}
