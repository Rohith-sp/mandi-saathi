// Quality grade price pick and freshness filter. CALC_SPEC sections 8 and 9.
// Pure: no I/O, `today`-derived values are passed in.

import { CALC_CONFIG, CROPS } from "./config"
import type { OptionId } from "./options"

export type Quality = "good" | "medium" | "low"

export interface PriceRange {
  modalPrice: number
  minPrice?: number | null
  maxPrice?: number | null
}

/**
 * Price used for a mandi at the stated quality: max for good, modal for
 * medium (and for not stated), min for low. A missing min/max falls back to modal.
 */
export function priceForQuality(row: PriceRange, quality: Quality | undefined): number {
  if (quality === "good") return row.maxPrice ?? row.modalPrice
  if (quality === "low") return row.minPrice ?? row.modalPrice
  return row.modalPrice
}

/**
 * Days between harvest and money for each option. sell_local and sell_far_alone
 * move the lot the same day. A pool waits for its sale week (worst case: its
 * last day). store_loan holds the lot STORE_MONTHS.
 */
export function optionDelayDays(id: OptionId, daysToSaleWeekEnd: number): number {
  switch (id) {
    case "sell_far_pooled":
      return daysToSaleWeekEnd
    case "store_loan":
      return CALC_CONFIG.STORE_MONTHS * CALC_CONFIG.STORE_DELAY_DAYS_PER_MONTH
    default:
      return 0
  }
}

export interface Freshness {
  daysSinceHarvest: number
  shelfLifeDays: number
  /** Options removed because harvest age plus their delay passes the shelf life. */
  removed: OptionId[]
}

/**
 * Which options a lot is too old for. No filter when the crop has no sourced
 * shelf life or the farmer did not say. sell_local is never removed (the
 * trader baseline is always spoken).
 */
export function freshnessFilter(inputs: {
  crop: string
  daysSinceHarvest: number | undefined
  daysToSaleWeekEnd: number
  ids: OptionId[]
}): Freshness | null {
  const { crop, daysSinceHarvest, daysToSaleWeekEnd, ids } = inputs
  const shelfLifeDays = CROPS[crop]?.shelfLifeDays
  if (shelfLifeDays === undefined || daysSinceHarvest === undefined) return null
  const removed = ids.filter(
    (id) =>
      id !== "sell_local" &&
      daysSinceHarvest + optionDelayDays(id, daysToSaleWeekEnd) > shelfLifeDays
  )
  return { daysSinceHarvest, shelfLifeDays, removed }
}
