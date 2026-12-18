/**
 * End-of-run summary for scripts/ingest-prices.ts. Pure: no I/O.
 */

export interface DroppedCounts {
  unmappedCommodity: number
  unknownMarket: number
  invalidPriceOrDate: number
  duplicates: number
}

export interface CropRunCounts {
  /** Source rows whose commodity mapped to this crop (before any other drop). */
  sourceRows: number
  /** Rows that passed cleaning and were queued for upsert this run. */
  accepted: number
}

export function emptyDropped(): DroppedCounts {
  return { unmappedCommodity: 0, unknownMarket: 0, invalidPriceOrDate: 0, duplicates: 0 }
}

export function mergeRun(
  a: { dropped: DroppedCounts; perCrop: Record<string, CropRunCounts> },
  b: { dropped: DroppedCounts; perCrop: Record<string, CropRunCounts> }
): { dropped: DroppedCounts; perCrop: Record<string, CropRunCounts> } {
  const dropped = emptyDropped()
  for (const k of Object.keys(dropped) as (keyof DroppedCounts)[]) dropped[k] = a.dropped[k] + b.dropped[k]
  const perCrop: Record<string, CropRunCounts> = {}
  for (const src of [a.perCrop, b.perCrop]) {
    for (const [id, c] of Object.entries(src)) {
      const cur = perCrop[id] ?? { sourceRows: 0, accepted: 0 }
      perCrop[id] = { sourceRows: cur.sourceRows + c.sourceRows, accepted: cur.accepted + c.accepted }
    }
  }
  return { dropped, perCrop }
}

/**
 * Summary lines plus the active crops that are genuinely empty: they had
 * prices in the last 30 days (so are in season) yet the source returned no
 * rows for them and nothing was accepted this run. Crops with no recent
 * history (e.g. mango off-season) never fail the run.
 */
export function summarizeIngest({
  activeCropIds,
  perCrop,
  dropped,
  cropsWithRecentHistory,
}: {
  activeCropIds: string[]
  perCrop: Record<string, CropRunCounts>
  dropped: DroppedCounts
  cropsWithRecentHistory: ReadonlySet<string>
}): { lines: string[]; emptyCrops: string[] } {
  const lines = [
    `Dropped rows: unmapped commodity=${dropped.unmappedCommodity} unknown market=${dropped.unknownMarket} ` +
      `invalid price/date=${dropped.invalidPriceOrDate} duplicates=${dropped.duplicates}`,
  ]
  const emptyCrops: string[] = []
  for (const id of activeCropIds) {
    const c = perCrop[id] ?? { sourceRows: 0, accepted: 0 }
    lines.push(`Crop ${id}: source rows=${c.sourceRows} accepted=${c.accepted}`)
    if (c.sourceRows === 0 && c.accepted === 0 && cropsWithRecentHistory.has(id)) emptyCrops.push(id)
  }
  return { lines, emptyCrops }
}
