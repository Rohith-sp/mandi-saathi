import { createServiceClient } from "../lib/supabase/service"
import { CALC_CONFIG, CROPS } from "../lib/calc/config"
import { MS_PER_DAY, kolkataDate } from "../lib/calc/time"
import { priceGapRows } from "../lib/analytics/price-gap"

// Problem proof, see lib/analytics/price-gap.ts.
// Usage: npm run gap -- [crop=tomato] [qtl=15] [district=Kolar] [days=365]

async function main() {
  const args = Object.fromEntries(process.argv.slice(2).map((a) => a.split("=") as [string, string]))
  const cropId = args.crop ?? "tomato"
  const qtl = Number(args.qtl ?? 15)
  const district = args.district ?? "Kolar"
  const windowDays = Number(args.days ?? 365)
  const crop = CROPS[cropId]
  if (!crop) throw new Error(`Unknown crop ${cropId}`)

  const supabase = createServiceClient()
  const { data: mandis, error } = await supabase.from("mandis").select("id, name, district, location, commission_pct")
  if (error) throw error

  const since = kolkataDate(new Date(Date.now() - windowDays * MS_PER_DAY))
  const prices = new Map<string, Map<string, number>>() // mandi_id → date → modal
  for (let from = 0; ; from += 1000) {
    const { data, error: e } = await supabase
      .from("prices")
      .select("mandi_id, price_date, modal_price")
      .eq("crop_id", cropId)
      .gte("price_date", since)
      .order("mandi_id")
      .order("price_date")
      .range(from, from + 999)
    if (e) throw e
    for (const r of data ?? []) {
      if (!prices.has(r.mandi_id)) prices.set(r.mandi_id, new Map())
      prices.get(r.mandi_id)!.set(r.price_date, Number(r.modal_price))
    }
    if ((data ?? []).length < 1000) break
  }

  const threshold = 300
  console.log(`Crop ${cropId}, ${qtl} qtl, same-day modal prices since ${since}, far mandis within ${CALC_CONFIG.FAR_MANDI_MAX_KM} road km`)
  console.log(`| Local mandi | Days | Nearby mandi pays more | Gain > ₹${threshold}/qtl | Median gain per trip (₹) | Most often best |`)
  console.log("|---|---|---|---|---|---|")
  for (const r of priceGapRows({ mandis: mandis ?? [], prices, cropId, qtl, district, thresholdRsPerQtl: threshold })) {
    console.log(`| ${r.mandiName} | ${r.days} | ${r.farBetterPct}% | ${r.gainOver.pct}% | ${r.medianGainRs} | ${r.mostOftenBest ?? "-"} |`)
  }
}

if (process.argv[1]?.endsWith("price-gap.ts")) {
  main().catch((err) => {
    console.error(err)
    process.exit(1)
  })
}
