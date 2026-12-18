import { expect, it } from "vitest"
import { emptyDropped, summarizeIngest } from "../lib/ingest/summary"

const base = { dropped: { ...emptyDropped(), unknownMarket: 2, duplicates: 1 } }

it("flags an in-season crop with no source rows and nothing accepted", () => {
  const r = summarizeIngest({
    ...base,
    activeCropIds: ["ragi", "tomato"],
    perCrop: { tomato: { sourceRows: 5, accepted: 4 } },
    cropsWithRecentHistory: new Set(["ragi", "tomato"]),
  })
  expect(r.emptyCrops).toEqual(["ragi"])
  expect(r.lines[0]).toContain("unknown market=2")
  expect(r.lines).toContain("Crop tomato: source rows=5 accepted=4")
})

it("does not flag an off-season crop with no recent history", () => {
  const r = summarizeIngest({
    ...base,
    activeCropIds: ["mango"],
    perCrop: {},
    cropsWithRecentHistory: new Set(),
  })
  expect(r.emptyCrops).toEqual([])
})

it("does not flag a crop whose source rows were all dropped", () => {
  const r = summarizeIngest({
    ...base,
    activeCropIds: ["ragi"],
    perCrop: { ragi: { sourceRows: 3, accepted: 0 } },
    cropsWithRecentHistory: new Set(["ragi"]),
  })
  expect(r.emptyCrops).toEqual([])
})
