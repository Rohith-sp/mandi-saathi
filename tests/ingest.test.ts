import { afterEach, expect, it, vi } from "vitest"
import { ingestPrices } from "../scripts/ingest-prices"
import type { Db } from "../lib/supabase/service"

afterEach(() => vi.unstubAllGlobals())

it("backfills recent IST dates without overwriting daily prices", async () => {
  const daily = { market: "Sedam APMC", commodity: "Tur", arrival_date: "09/12/2026",
    min_price: 8200, max_price: 9000, modal_price: 8500 }
  const historical = { Market: "Sedam", Commodity: "Tur", Arrival_Date: "08/12/2026",
    Min_Price: 8000, Max_Price: 9000, Modal_Price: 8300 }
  const fetchPage = vi.fn(async (input: string) => {
    const url = new URL(input)
    if (url.pathname.endsWith("/daily")) return Response.json({ records: [daily] })
    if (url.searchParams.get("filters[Arrival_Date]") === "08/12/2026") {
      return Response.json({ records: [historical, { ...historical, Arrival_Date: "01/12/2026" }] })
    }
    return Response.json({ records: [] })
  })
  vi.stubGlobal("fetch", fetchPage)
  const upsert = vi.fn().mockResolvedValue({ error: null, count: 1 })
  const db = {
    from: (table: string) => ({
      select: async () => ({ data: table === "crop_aliases"
        ? [{ alias: "tur", crop_id: "tur" }]
        : [{ id: "sedam", name: "Sedam APMC", district: "Kalaburagi" }] }),
      upsert,
    }),
  } as unknown as Db

  await ingestPrices({
    apiKey: "test",
    resourceId: "daily",
    historyResourceId: "history",
    state: "Karnataka",
    districts: ["Kalaburagi"],
    supabase: db,
    today: new Date("2026-12-08T20:00:00Z"),
    log: () => {},
  })

  expect(fetchPage).toHaveBeenCalledTimes(9)
  expect(upsert).toHaveBeenNthCalledWith(1, [
    expect.objectContaining({ mandi_id: "sedam", price_date: "2026-12-09", modal_price: 8500 }),
  ], expect.objectContaining({ ignoreDuplicates: false }))
  expect(upsert).toHaveBeenNthCalledWith(2, [
    expect.objectContaining({ mandi_id: "sedam", price_date: "2026-12-08", modal_price: 8300 }),
  ], expect.objectContaining({ ignoreDuplicates: true }))
})
