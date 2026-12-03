import { readFileSync } from "node:fs"
import { z } from "zod"
import { createServiceClient } from "../lib/supabase/service"
import { seedReferenceData } from "./seed"

/**
 * Seed reference data from a JSON file you supply.
 *
 * Usage:
 *   npm run seed                 # reads supabase/seed/reference.json
 *   npm run seed -- path/to.json
 *   npm run seed -- --villages data/seed/villages.json --mandis supabase/seed/mandi-candidates.json
 *       adds generated lists from `npm run places` (open data, see docs/data-notes.md).
 *       Only mandi candidates with status "ok" are loaded unless --include-review;
 *       entries in reference.json win over generated ones.
 *
 * The file must contain REAL names and coordinates (OpenStreetMap / Google
 * Maps). Nothing is invented here. Mandi `name` must match the data.gov.in
 * `market` string exactly, and `district` the data.gov.in `district`.
 *
 * {
 *   "fpo": { "name": "...", "district": "..." },
 *   "villages":   [{ "name", "name_kn?", "taluk?", "district", "lat", "lng" }],
 *   "mandis":     [{ "name", "district", "lat", "lng", "commission_pct?" }],
 *   "warehouses": [{ "name", "lat", "lng", "wdra_registered?", "charge_per_qtl_month?", "capacity_qtl?" }]
 * }
 */

const lat = z.number().gte(-90).lte(90)
const lng = z.number().gte(-180).lte(180)

const referenceSchema = z.object({
  fpo: z.object({
    name: z.string().min(1),
    district: z.string().min(1),
  }),
  villages: z
    .array(
      z.object({
        source_id: z.string().min(1).optional(),
        name: z.string().min(1),
        name_kn: z.string().min(1).optional(),
        taluk: z.string().min(1).nullish().transform((t) => t ?? undefined),
        district: z.string().min(1),
        lat,
        lng,
      })
    )
    .default([]),
  mandis: z
    .array(
      z.object({
        name: z.string().min(1),
        district: z.string().min(1),
        lat,
        lng,
        commission_pct: z.number().min(0).max(100).optional(),
      })
    )
    .default([]),
  warehouses: z
    .array(
      z.object({
        name: z.string().min(1),
        lat,
        lng,
        wdra_registered: z.boolean().optional(),
        charge_per_qtl_month: z.number().min(0).optional(),
        capacity_qtl: z.number().positive().optional(),
      })
    )
    .default([]),
})

const generatedVillages = z.array(
  z.object({
    source_id: z.string().min(1),
    name: z.string().min(1),
    taluk: z.string().nullish().transform((t) => t ?? undefined),
    district: z.string().min(1),
    lat,
    lng,
  })
)

const mandiCandidates = z.array(
  z.object({
    market: z.string().min(1), // data.gov.in spelling, used by ingest to match prices
    district: z.string().min(1),
    status: z.enum(["ok", "review", "unmatched"]),
    lat: lat.nullable(),
    lng: lng.nullable(),
  })
)

function argValue(flag: string): string | undefined {
  const i = process.argv.indexOf(flag)
  return i >= 0 ? process.argv[i + 1] : undefined
}

function readJsonFile(file: string): unknown {
  try {
    return JSON.parse(readFileSync(file, "utf8"))
  } catch (err) {
    console.error(`Cannot read ${file}: ${(err as Error).message}`)
    process.exit(1)
  }
}

async function main() {
  const valueFlags = new Set(["--villages", "--mandis"])
  const positional = process.argv.slice(2).filter((a, i, all) => !a.startsWith("--") && !valueFlags.has(all[i - 1]))
  const file = positional[0] ?? "supabase/seed/reference.json"

  let raw: string
  try {
    raw = readFileSync(file, "utf8")
  } catch {
    console.error(`Cannot read ${file}.
Create it from supabase/seed/reference.example.json and fill in real
coordinates (OpenStreetMap / Google Maps). Do not invent data.`)
    process.exit(1)
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch (err) {
    console.error(`${file} is not valid JSON: ${(err as Error).message}`)
    process.exit(1)
  }

  const result = referenceSchema.safeParse(parsed)
  if (!result.success) {
    console.error(`${file} does not match the expected shape:`)
    for (const issue of result.error.issues) {
      console.error(`  ${issue.path.join(".") || "(root)"}: ${issue.message}`)
    }
    process.exit(1)
  }

  const { fpo, warehouses } = result.data
  const villages = [...result.data.villages]
  const mandis = [...result.data.mandis]

  const villagesFile = argValue("--villages")
  if (villagesFile) {
    const gen = generatedVillages.parse(readJsonFile(villagesFile))
    villages.push(...gen)
    console.log(`${villagesFile}: ${gen.length} villages`)
  }

  const mandisFile = argValue("--mandis")
  if (mandisFile) {
    const includeReview = process.argv.includes("--include-review")
    const all = mandiCandidates.parse(readJsonFile(mandisFile))
    const usable = all.filter(
      (m) => (m.status === "ok" || (includeReview && m.status === "review")) && m.lat !== null && m.lng !== null
    )
    const have = new Set(mandis.map((m) => `${m.name.toLowerCase()}|${m.district.toLowerCase()}`))
    for (const m of usable) {
      if (have.has(`${m.market.toLowerCase()}|${m.district.toLowerCase()}`)) continue // reference.json wins
      mandis.push({ name: m.market, district: m.district, lat: m.lat as number, lng: m.lng as number })
    }
    console.log(
      `${mandisFile}: ${usable.length} of ${all.length} candidates usable` +
        (includeReview ? " (ok + review)" : " (ok only; --include-review to add review rows)")
    )
  }

  const supabase = createServiceClient()

  await seedReferenceData({ supabase, fpo, villages, mandis, warehouses })
}

main().catch((err) => {
  console.error("Seed failed:", (err as Error).message)
  process.exit(1)
})
