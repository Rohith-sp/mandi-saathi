import { createServiceClient } from "../lib/supabase/service"
import { retailRowSchema } from "../lib/ingest/retail"

/**
 * Add ONE retail price by hand. The source URL is mandatory: copy the price the store
 * publishes on its own site, with the date you saw it. No scraping, no invented rows.
 *
 *   npm run retail:add -- --store "BigBasket" --crop tomato --price 42 \
 *       --date 2026-12-13 --url https://www.bigbasket.com/... [--note "1 kg pack"]
 *
 * --price is Rs per kg. Re-running with the same store+crop+date replaces that row.
 */
function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`)
  return i > -1 ? process.argv[i + 1] : undefined
}

async function main() {
  const parsed = retailRowSchema.safeParse({
    store: arg("store"),
    crop_id: arg("crop"),
    price_rs_per_kg: arg("price"),
    price_date: arg("date"),
    source_url: arg("url"),
    note: arg("note"),
  })
  if (!parsed.success) {
    console.error(parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("\n"))
    console.error('usage: npm run retail:add -- --store "X" --crop tomato --price 42 --date YYYY-MM-DD --url https://... [--note "..."]')
    process.exit(1)
  }
  const supabase = createServiceClient()
  const { error } = await supabase
    .from("retail_prices")
    .upsert({ ...parsed.data, note: parsed.data.note ?? null }, { onConflict: "store,crop_id,price_date" })
  if (error) {
    console.error("Insert failed:", error.message)
    process.exit(1)
  }
  console.log(`Saved: ${parsed.data.store} ${parsed.data.crop_id} Rs ${parsed.data.price_rs_per_kg}/kg on ${parsed.data.price_date}`)
}
main()
