import { z } from "zod"
import { kolkataSaleWeek } from "@/lib/calc/time"

import { REQUESTS_MAX_PAGE } from "../config"

export const REQUEST_STATUSES = ["open", "pooled", "closed"] as const

// searchParams values can be string | string[] | undefined; keep the first.
const firstString = (v: unknown) => (Array.isArray(v) ? v[0] : v)
const blankToUndefined = (v: unknown) => {
  const s = firstString(v)
  if (typeof s !== "string") return undefined
  const t = s.trim()
  return t === "" ? undefined : t
}

/**
 * Query-string filters for /requests. Each field falls back on its own when
 * invalid, so one bad value never throws or discards the other filters.
 */
export const requestFiltersSchema = z.object({
  crop: z
    .preprocess(blankToUndefined, z.string().regex(/^[a-z][a-z0-9_]{0,31}$/).optional())
    .catch(undefined),
  status: z
    .preprocess(blankToUndefined, z.enum(REQUEST_STATUSES).optional())
    .catch(undefined),
  // sale_week is a date column (Monday of the target week, IST).
  week: z
    .preprocess(blankToUndefined, z.string().date().transform(
      (date) => kolkataSaleWeek(new Date(`${date}T12:00:00+05:30`))
    ).optional())
    .catch(undefined),
  page: z
    .preprocess(
      blankToUndefined,
      z.coerce.number().int().min(1).max(REQUESTS_MAX_PAGE).default(1)
    )
    .catch(1),
})

export type RequestFilters = z.infer<typeof requestFiltersSchema>

export function parseRequestFilters(sp: Record<string, unknown>): RequestFilters {
  return requestFiltersSchema.parse(sp)
}

/** Build a /requests URL keeping the active filters. */
export function requestsHref(filters: RequestFilters, page: number): string {
  const qs = new URLSearchParams()
  if (filters.crop) qs.set("crop", filters.crop)
  if (filters.status) qs.set("status", filters.status)
  if (filters.week) qs.set("week", filters.week)
  if (page > 1) qs.set("page", String(page))
  const s = qs.toString()
  return s ? `/requests?${s}` : "/requests"
}
