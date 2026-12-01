// Pure cleaning helpers shared by scripts/ingest-prices.ts and
// scripts/backfill-prices.ts. No I/O, no Supabase, no fetch, no Date.now().
// Rules: docs/API.md "Cleaning rules".

/**
 * Parse a dd/mm/yyyy date (data.gov.in / AGMARKNET format) as an IST
 * calendar date. Returns "YYYY-MM-DD" or null. Rejects dates that do not
 * exist (e.g. 31/02/2026) with a round-trip check.
 */
export function parseDateIST(s: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s.trim())
  if (!m) return null
  const dd = Number(m[1])
  const mm = Number(m[2])
  const yyyy = Number(m[3])
  // The string is already an IST calendar date; use UTC arithmetic only to
  // validate it, so the host time zone cannot shift the day.
  const d = new Date(Date.UTC(yyyy, mm - 1, dd))
  if (
    d.getUTCFullYear() !== yyyy ||
    d.getUTCMonth() !== mm - 1 ||
    d.getUTCDate() !== dd
  ) {
    return null
  }
  return `${m[3]}-${m[2]}-${m[1]}`
}

/** Parse a price in ₹/quintal. Returns null unless finite and > 0. */
export function parsePrice(v: string | number | null | undefined): number | null {
  if (v === null || v === undefined) return null
  if (typeof v === "string" && v.trim() === "") return null
  const n = Number(v)
  if (!Number.isFinite(n) || n <= 0) return null
  return n
}

/** Parse an optional arrivals quantity. Returns null if missing or invalid. */
export function parseArrivals(v: string | number | null | undefined): number | null {
  if (v === null || v === undefined) return null
  if (typeof v === "string" && v.trim() === "") return null
  const n = Number(v)
  if (!Number.isFinite(n) || n < 0) return null
  return n
}

export interface RawPriceFields {
  arrival_date: string
  min_price: string | number
  max_price: string | number
  modal_price: string | number
}

export type CleanPriceResult =
  | {
      ok: true
      priceDate: string
      minPriceRsPerQtl: number
      maxPriceRsPerQtl: number
      modalPriceRsPerQtl: number
    }
  | { ok: false; reason: "invalid_date" | "invalid_price" | "modal_out_of_range" }

/**
 * Validate one row: date parses as a real IST date, every price > 0,
 * and min <= modal <= max.
 */
export function cleanPriceFields(row: RawPriceFields): CleanPriceResult {
  const priceDate = parseDateIST(row.arrival_date)
  if (!priceDate) return { ok: false, reason: "invalid_date" }
  const min = parsePrice(row.min_price)
  const max = parsePrice(row.max_price)
  const modal = parsePrice(row.modal_price)
  if (min === null || max === null || modal === null) {
    return { ok: false, reason: "invalid_price" }
  }
  if (modal < min || modal > max) return { ok: false, reason: "modal_out_of_range" }
  return {
    ok: true,
    priceDate,
    minPriceRsPerQtl: min,
    maxPriceRsPerQtl: max,
    modalPriceRsPerQtl: modal,
  }
}

/**
 * Split one CSV line, honouring double quotes ("a,b" stays one field and
 * "" inside quotes is a literal quote). Fields are returned untrimmed.
 */
export function splitCsvLine(line: string): string[] {
  const out: string[] = []
  let field = ""
  let inQuotes = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          field += '"'
          i++
        } else {
          inQuotes = false
        }
      } else {
        field += ch
      }
    } else if (ch === '"') {
      inQuotes = true
    } else if (ch === ",") {
      out.push(field)
      field = ""
    } else {
      field += ch
    }
  }
  out.push(field)
  return out
}

export interface DedupableRow {
  mandi_id: string
  crop_id: string
  price_date: string
  arrivals?: number | null
}

/**
 * One row per (mandi, crop, date): keep the row with the highest arrivals;
 * if arrivals are missing or tied, keep the first seen. Order of first
 * appearance is preserved.
 */
export function dedupePriceRows<T extends DedupableRow>(rows: T[]): T[] {
  const byKey = new Map<string, T>()
  for (const r of rows) {
    const key = `${r.mandi_id}|${r.crop_id}|${r.price_date}`
    const prev = byKey.get(key)
    if (!prev) {
      byKey.set(key, r)
      continue
    }
    const prevArr = prev.arrivals ?? null
    const curArr = r.arrivals ?? null
    if (curArr !== null && (prevArr === null || curArr > prevArr)) {
      byKey.set(key, r)
    }
  }
  return [...byKey.values()]
}

/** Split an array into chunks of at most `size`. */
export function chunk<T>(items: T[], size: number): T[][] {
  if (size <= 0) throw new Error("chunk size must be > 0")
  const out: T[][] = []
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size))
  return out
}
