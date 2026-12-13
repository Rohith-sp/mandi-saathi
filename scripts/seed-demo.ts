/**
 * Demo activity data for the operator dashboard (requests, map, pools).
 *
 *   npm run seed:demo             add demo rows (idempotent)
 *   npm run seed:demo -- --reset  delete demo rows, then add them again
 *   npm run seed:demo -- --clear  delete demo rows only
 *
 * What it writes: farmers, sale_requests, pools, pool_members. Reference data
 * (crops, mandis, villages, prices, forecasts, warehouses, weather) is real and
 * left alone. Demo rows go to a separate "Demo FPO (sample data)" FPO, created
 * on first run.
 *
 * Every amount comes from the real advice engine (buildAdvice) on today's
 * prices, with the same warehouse and rain lookups and the same response
 * builder (toApiResponse) as /api/advise, minus the SMS step. Every row has
 * quality, days since harvest and debt, as the call now requires them. loan_interest is only "yes"/"no" where a storage_note was offered.
 * No mango rows: mango has no price outside April to August.
 *
 * Safety:
 * - Demo phones are +910000000NNN. toE164India rejects them, so no SMS is sent
 *   and Bolna refuses to dial them, even if someone confirms a demo pool.
 * - Demo rows are tagged: phone prefix DEMO_PHONE_PREFIX, call_id "seed-...".
 *   --reset/--clear delete only tagged rows, never anything else.
 * - Current-week demo requests have pool_interest = false, so they never join
 *   a live demo pool and never add a shared-truck option to a real caller.
 *   Demo pools are past weeks and already final (confirmed/cancelled).
 */
import { createServiceClient } from "../lib/supabase/service"
import { resolveVillage, loadPricesWithForecast, loadWarehouseForAdvice, upsertFarmer, saveSaleRequest } from "../lib/data/advise"
import { buildAdvice, toApiResponse } from "../lib/advise/build-advice"
import { getRainOutlook } from "../lib/data/weather"
import { rainNote } from "../lib/calc/rain"
import { adviseRequestId } from "../lib/advise/request-id"
import { CALC_CONFIG, CROPS, FORECAST_CONFIG } from "../lib/calc/config"
import { kolkataDate, kolkataISOWeek, kolkataSaleWeek } from "../lib/calc/time"

const DEMO_PHONE_PREFIX = "+910000000"
const CALL_ID_PREFIX = "seed-"

type Db = ReturnType<typeof createServiceClient>
type PoolPlan = { key: string; status: "confirmed" | "cancelled"; pickupPlace: string; vehicle: string }

interface RequestPlan {
  n: number // stable number: phone suffix and call_id
  taluk: string
  villageIndex: number // which village (alphabetical) of that taluk
  crop: "tomato" | "ragi"
  qtl: number
  debt?: number
  weeksAgo: 0 | 1 | 2
  quality: "good" | "medium" | "low"
  daysSinceHarvest: number
  loan?: "yes" | "no" // answer to the warehouse-loan question, if one was offered
  pool?: { key: string; response: "yes" | "no" | "no_answer" }
}

// Past pools: already answered, so there is nothing to click and nobody to dial.
const POOLS: PoolPlan[] = [
  { key: "A", status: "confirmed", pickupPlace: "Srinivaspur bus stand", vehicle: "Tata 407" },
  { key: "B", status: "confirmed", pickupPlace: "Kolar APMC gate", vehicle: "Eicher 14 ft" },
  { key: "C", status: "cancelled", pickupPlace: "Mulbagal bus stand", vehicle: "" },
]

const REQUESTS: RequestPlan[] = [
  // Two weeks ago: tomato truck pool from Srinivaspur, everyone joined.
  { n: 101, taluk: "Srinivaspur", villageIndex: 3, crop: "tomato", qtl: 12, quality: "good", daysSinceHarvest: 1, weeksAgo: 2, pool: { key: "A", response: "yes" } },
  { n: 102, taluk: "Srinivaspur", villageIndex: 11, crop: "tomato", qtl: 15, daysSinceHarvest: 2, quality: "medium", weeksAgo: 2, pool: { key: "A", response: "yes" } },
  { n: 103, taluk: "Srinivaspur", villageIndex: 19, crop: "tomato", qtl: 20, debt: 15000, quality: "medium", daysSinceHarvest: 3, weeksAgo: 2, pool: { key: "A", response: "yes" } },
  // Last week: ragi pool from Kolar taluk, one member dropped out.
  { n: 104, taluk: "Kolar", villageIndex: 5, crop: "ragi", qtl: 20, quality: "good", loan: "yes", daysSinceHarvest: 20, weeksAgo: 1, pool: { key: "B", response: "yes" } },
  { n: 105, taluk: "Kolar", villageIndex: 14, crop: "ragi", qtl: 18, loan: "no", quality: "medium", daysSinceHarvest: 35, weeksAgo: 1, pool: { key: "B", response: "yes" } },
  { n: 106, taluk: "Kolar", villageIndex: 22, crop: "ragi", qtl: 10, quality: "low", daysSinceHarvest: 25, weeksAgo: 1, pool: { key: "B", response: "no" } },
  // Last week: tomato pool from Mulbagal that fell through.
  { n: 107, taluk: "Mulbagal", villageIndex: 4, crop: "tomato", qtl: 14, quality: "low", daysSinceHarvest: 4, weeksAgo: 1, pool: { key: "C", response: "no" } },
  { n: 108, taluk: "Mulbagal", villageIndex: 9, crop: "tomato", qtl: 16, quality: "medium", daysSinceHarvest: 2, weeksAgo: 1, pool: { key: "C", response: "no_answer" } },
  // Last week: sold alone. (No tur rows: no Kolar-area mandi has a recent tur price.)
  { n: 109, taluk: "Malur", villageIndex: 7, crop: "ragi", qtl: 16, quality: "medium", loan: "yes", daysSinceHarvest: 30, weeksAgo: 1 },
  { n: 110, taluk: "Bangarapet", villageIndex: 12, crop: "tomato", qtl: 8, daysSinceHarvest: 3, quality: "good", weeksAgo: 1 },
  // This week: open requests on the dashboard (pool_interest false: never pooled).
  { n: 111, taluk: "Malur", villageIndex: 2, crop: "tomato", qtl: 10, quality: "good", daysSinceHarvest: 1, weeksAgo: 0 },
  { n: 112, taluk: "Kolar", villageIndex: 30, crop: "tomato", qtl: 8, debt: 8000, daysSinceHarvest: 9, quality: "medium", weeksAgo: 0 },
  { n: 113, taluk: "Bangarapet", villageIndex: 25, crop: "ragi", qtl: 25, quality: "medium", loan: "yes", daysSinceHarvest: 40, weeksAgo: 0 },
  { n: 114, taluk: "Mulbagal", villageIndex: 17, crop: "tomato", qtl: 12, quality: "medium", daysSinceHarvest: 2, weeksAgo: 0 },
  { n: 115, taluk: "Srinivaspur", villageIndex: 28, crop: "ragi", qtl: 12, quality: "good", daysSinceHarvest: 28, weeksAgo: 0 },
  { n: 116, taluk: "Bangarapet", villageIndex: 33, crop: "tomato", qtl: 18, quality: "low", daysSinceHarvest: 6, weeksAgo: 0 },
  { n: 117, taluk: "Kolar", villageIndex: 40, crop: "ragi", qtl: 9, loan: "no", quality: "medium", daysSinceHarvest: 15, weeksAgo: 0 },
  { n: 118, taluk: "Malur", villageIndex: 21, crop: "ragi", qtl: 14, debt: 20000, quality: "good", loan: "yes", daysSinceHarvest: 45, weeksAgo: 0 },
]

const DAY_MS = 86_400_000

function addDays(isoDate: string, days: number): string {
  return new Date(Date.parse(`${isoDate}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10)
}

async function clearDemo(supabase: Db): Promise<void> {
  const { data: reqs, error } = await supabase.from("sale_requests").select("id").like("call_id", `${CALL_ID_PREFIX}%`)
  if (error) throw error
  const reqIds = (reqs ?? []).map((r) => r.id)
  if (reqIds.length > 0) {
    const { data: members, error: mErr } = await supabase.from("pool_members").select("pool_id").in("sale_request_id", reqIds)
    if (mErr) throw mErr
    const poolIds = [...new Set((members ?? []).map((m) => m.pool_id))]
    if (poolIds.length > 0) {
      // Demo pools hold only demo requests (they are past weeks and final).
      await must(supabase.from("pool_members").delete().in("pool_id", poolIds))
      await must(supabase.from("pools").delete().in("id", poolIds))
    }
  }
  const { data: farmers, error: fErr } = await supabase.from("farmers").select("id").like("phone", `${DEMO_PHONE_PREFIX}%`)
  if (fErr) throw fErr
  const farmerIds = (farmers ?? []).map((f) => f.id)
  if (farmerIds.length > 0) await must(supabase.from("sms_log").delete().in("farmer_id", farmerIds))
  if (reqIds.length > 0) await must(supabase.from("sale_requests").delete().in("id", reqIds))
  if (farmerIds.length > 0) await must(supabase.from("farmers").delete().in("id", farmerIds))
  console.log(`Cleared ${reqIds.length} demo requests and ${farmerIds.length} demo farmers.`)
}

async function must(p: PromiseLike<{ error: unknown }>): Promise<void> {
  const { error } = await p
  if (error) throw error
}

async function villageNames(supabase: Db, taluk: string): Promise<string[]> {
  const { data, error } = await supabase.from("villages").select("name").eq("taluk", taluk).order("name").limit(500)
  if (error) throw error
  return [...new Set((data ?? []).map((v) => v.name))]
}

/**
 * The FPO that holds demo rows. Kept apart from the real FPO so the public
 * read-only demo login (scripts/create-operator.ts --demo) sees sample data
 * only, never real callers. Created on first run.
 */
const DEMO_FPO_NAME = "Demo FPO (sample data)"

async function demoFpoId(supabase: Db): Promise<string> {
  const { data, error } = await supabase.from("fpos").select("id").eq("name", DEMO_FPO_NAME).limit(2)
  if (error) throw error
  if (data && data.length > 1) throw new Error(`More than one FPO named "${DEMO_FPO_NAME}"`)
  if (data && data.length === 1) return data[0].id
  const { data: created, error: insErr } = await supabase
    .from("fpos")
    .insert({ name: DEMO_FPO_NAME, district: "Kolar" })
    .select("id")
    .single()
  if (insErr) throw insErr
  return created.id
}

async function seed(supabase: Db): Promise<void> {
  const fpoId = await demoFpoId(supabase)

  const today = new Date()
  const thisWeek = kolkataSaleWeek(today)
  const namesByTaluk = new Map<string, string[]>()
  const poolMembers = new Map<string, { requestId: string; qtl: number; crop: string; mandiId: string; weeksAgo: number; response: string }[]>()
  let saved = 0

  for (const plan of REQUESTS) {
    if (!namesByTaluk.has(plan.taluk)) namesByTaluk.set(plan.taluk, await villageNames(supabase, plan.taluk))
    const names = namesByTaluk.get(plan.taluk)!
    // Walk forward from the planned index until a name resolves to one place.
    let village = null
    for (let i = 0; i < names.length && !village?.location; i++) {
      village = await resolveVillage({ supabase, villageName: names[(plan.villageIndex * 37 + i) % names.length], taluk: plan.taluk })
    }
    if (!village?.location) {
      console.log(`skip ${plan.n}: no village resolved in ${plan.taluk}`)
      continue
    }
    const { lat, lng } = village.location

    const { prices, localForecast } = await loadPricesWithForecast({
      supabase,
      cropId: plan.crop,
      lat,
      lng,
      maxDistanceKm: CALC_CONFIG.FAR_MANDI_MAX_KM,
      staleDays: CALC_CONFIG.PRICE_STALE_DAYS,
      isoWeek: kolkataISOWeek(today),
      horizonWeeks: FORECAST_CONFIG.HORIZON_WEEKS,
    })
    if (prices.length === 0) {
      console.log(`skip ${plan.n}: no ${plan.crop} price near ${village.name}`)
      continue
    }
    const [localMandi, ...farCandidates] = prices
    const debt = plan.debt ?? 0
    const [warehouse, rainOutlook] = await Promise.all([
      CROPS[plan.crop].storable ? loadWarehouseForAdvice({ supabase, lat, lng }) : undefined,
      getRainOutlook({ supabase, district: village.district, fromDate: kolkataDate(today), days: CALC_CONFIG.RAIN_OUTLOOK_DAYS }).catch(() => null),
    ])
    const advice = buildAdvice({
      crop: plan.crop,
      qtl: plan.qtl,
      debt,
      localMandi,
      farCandidates,
      forecast: localForecast,
      warehouse,
      openRequests: [],
      quality: plan.quality,
      daysSinceHarvest: plan.daysSinceHarvest,
      today,
    })
    const callId = `${CALL_ID_PREFIX}${plan.n}`
    const requestId = adviseRequestId(callId)
    const responseBody = toApiResponse({
      requestId,
      crop: plan.crop,
      qtl: plan.qtl,
      localMandi,
      advice,
      quality: plan.quality,
      daysSinceHarvest: plan.daysSinceHarvest,
      rain: rainNote(rainOutlook),
      smsQueued: false,
    })
    const options = responseBody.options

    const phone = `${DEMO_PHONE_PREFIX}${plan.n}`
    const farmerId = await upsertFarmer({ supabase, phone, villageId: village.id, fpoId })
    const saleWeek = addDays(thisWeek, -7 * plan.weeksAgo)
    await saveSaleRequest({
      supabase,
      id: requestId,
      farmerId,
      fpoId,
      callId,
      cropId: plan.crop,
      quantityQtls: plan.qtl,
      debtRupees: debt,
      lat,
      lng,
      saleWeek,
      quality: plan.quality,
      daysSinceHarvest: plan.daysSinceHarvest,
      options: responseBody,
    })

    const inPool = plan.pool && plan.pool.response === "yes"
    const createdAt = new Date(Date.parse(`${saleWeek}T04:30:00Z`) + (plan.n % 5) * DAY_MS / 5 + DAY_MS)
    await must(
      supabase
        .from("sale_requests")
        .update({
          pool_interest: plan.pool ? true : false,
          status: plan.weeksAgo === 0 ? "open" : inPool ? "pooled" : "closed",
          call_duration_s: 80 + ((plan.n * 37) % 70),
          loan_interest: responseBody.storage_note && plan.loan ? plan.loan : "not_asked",
          created_at: (plan.weeksAgo === 0 ? new Date(today.getTime() - (plan.n % 6) * 3_600_000) : createdAt).toISOString(),
        })
        .eq("id", requestId)
    )

    if (plan.pool) {
      // Target = the mandi of this farmer's best shared-truck option, else the best far mandi.
      const pooled = options.find((o) => o.id === "sell_far_pooled") ?? options.find((o) => o.id === "sell_far_alone")
      const mandi = prices.find((p) => p.mandi_name === pooled?.mandi) ?? farCandidates[0] ?? localMandi
      const list = poolMembers.get(plan.pool.key) ?? []
      list.push({ requestId, qtl: plan.qtl, crop: plan.crop, mandiId: mandi.mandi_id, weeksAgo: plan.weeksAgo, response: plan.pool.response })
      poolMembers.set(plan.pool.key, list)
    }
    saved++
    const notes = [
      responseBody.storage_note && "storage",
      responseBody.debt_note && "debt",
      responseBody.freshness_note && "freshness",
      responseBody.rain_note && "rain",
    ].filter(Boolean).join(",")
    console.log(`seeded ${plan.n}: ${plan.crop} ${plan.qtl} qtl, ${village.name} (${plan.taluk}), ${plan.weeksAgo} wk ago, ${options.length} options${notes ? ` [${notes}]` : ""}`)
  }

  for (const pool of POOLS) {
    const members = poolMembers.get(pool.key)
    if (!members || members.length === 0) continue
    const saleWeek = addDays(thisWeek, -7 * members[0].weeksAgo)
    const { data: created, error } = await supabase
      .from("pools")
      .insert({
        fpo_id: fpoId,
        crop_id: members[0].crop,
        type: "truck",
        target_mandi_id: members[0].mandiId,
        total_qtl: members.reduce((s, m) => s + m.qtl, 0),
        sale_week: saleWeek,
        status: pool.status,
        pickup_date: addDays(saleWeek, 3),
        pickup_place: pool.pickupPlace,
        vehicle_note: pool.vehicle || null,
        created_at: new Date(Date.parse(`${saleWeek}T09:00:00Z`) + DAY_MS).toISOString(),
      })
      .select("id")
      .single()
    if (error) throw error
    const respondedAt = new Date(Date.parse(`${saleWeek}T11:00:00Z`) + DAY_MS).toISOString()
    await must(
      supabase.from("pool_members").insert(
        members.map((m) => ({
          pool_id: created.id,
          sale_request_id: m.requestId,
          response: m.response,
          responded_at: m.response === "no_answer" ? null : respondedAt,
        }))
      )
    )
    console.log(`pool ${pool.key}: ${pool.status}, ${members.length} members`)
  }
  console.log(`Done: ${saved} demo requests.`)
}

async function main() {
  const supabase = createServiceClient()
  const args = process.argv.slice(2)
  if (args.includes("--reset") || args.includes("--clear")) await clearDemo(supabase)
  if (args.includes("--clear")) return
  // Re-running without --reset would duplicate the demo pools.
  const { count } = await supabase.from("sale_requests").select("id", { count: "exact", head: true }).like("call_id", `${CALL_ID_PREFIX}%`)
  if (!args.includes("--reset") && (count ?? 0) > 0) {
    console.log("Demo data already present. Use --reset to rebuild it.")
    return
  }
  await seed(supabase)
}

main().catch((err) => {
  console.error("seed-demo failed:", err instanceof Error ? err.message : err)
  process.exit(1)
})
