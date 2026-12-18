import { MS_PER_DAY } from "../calc/time"

/** Whole days between two YYYY-MM-DD dates. */
export function ageInDays(latest: string, today: string): number {
  return Math.round((Date.parse(today) - Date.parse(latest)) / MS_PER_DAY)
}

/** Newest price date for one crop and how old it is; nulls when the crop has no prices. */
export function cropFreshness(latest: string | null, today: string): { latest_price_date: string | null; age_days: number | null } {
  return { latest_price_date: latest, age_days: latest ? ageInDays(latest, today) : null }
}
