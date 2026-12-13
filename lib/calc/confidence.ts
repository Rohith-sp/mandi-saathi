// Confidence labels per CALC_SPEC.md §6.
// Pure: same inputs always produce the same label.

import { CALC_CONFIG } from "./config"

export type Confidence = "high" | "medium" | "low"

/**
 * Confidence for same-day sale options (sell_local, sell_far_alone,
 * sell_far_pooled). Based on price age only.
 *
 * high: price age <= 2 days
 * medium: 3-5 days
 * low: 6-7 days (or older)
 */
export function saleConfidence(priceAgeDays: number): Confidence {
  if (priceAgeDays <= CALC_CONFIG.PRICE_OLD_DAYS) return "high"
  if (priceAgeDays <= CALC_CONFIG.PRICE_MEDIUM_MAX_DAYS) return "medium"
  return "low"
}

/**
 * Confidence for the store_loan option.
 *
 * high: band (net90 - net10) / net50 <= 0.10 AND price age <= 2 AND years >= 3
 * medium: band <= 0.20 AND years >= 3 (and not high; price age not considered)
 * low: otherwise, or forecast built from < 3 years of data
 */
export function storeLoanConfidence(inputs: {
  band: number
  priceAgeDays: number
  yearsOfData: number
  /** false: the warehouse publishes no fee and the net uses the proxy rate. */
  storageChargeConfirmed: boolean
}): Confidence {
  const { band, priceAgeDays, yearsOfData, storageChargeConfirmed } = inputs
  if (yearsOfData < CALC_CONFIG.FORECAST_MIN_YEARS) return "low"
  if (!storageChargeConfirmed) return "low"
  if (band <= CALC_CONFIG.STORE_BAND_HIGH_MAX && priceAgeDays <= CALC_CONFIG.PRICE_OLD_DAYS) {
    return "high"
  }
  if (band <= CALC_CONFIG.STORE_BAND_MEDIUM_MAX) return "medium"
  return "low"
}

/**
 * Cap confidence for sell_far_pooled when the pool size is assumed rather
 * than observed from actual nearby requests.
 */
export function capPooledConfidence(
  confidence: Confidence,
  poolBasis: "observed" | "assumed"
): Confidence {
  if (poolBasis !== "assumed") return confidence
  if (confidence === "high") return "medium"
  return confidence
}
