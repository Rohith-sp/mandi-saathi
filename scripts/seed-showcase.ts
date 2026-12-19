/**
 * Showcase rows in a REAL operator's FPO, using real (Bolna-verified) phones, so the
 * jury demo shows a lived-in dashboard and a pool that can really be confirmed.
 *
 *   npm run seed:showcase -- --fpo <fpo_id> --phones +91AAA,+91BBB,+91CCC,+91DDD
 *   npm run seed:showcase -- --fpo <fpo_id> --phones ... --reset   rebuild
 *   npm run seed:showcase -- --clear                                delete showcase rows
 *
 * Phones come from the command line, never from this file (the repo is public).
 * Order matters: phone 1 = Mulbagal tomato, 2 = Srinivaspur tomato, 3 = Malur ragi,
 * 4 = Malur-taluk village ragi.
 *
 * Every amount comes from the real advice engine on today's prices (same path as
 * scripts/seed-demo.ts). Rows are tagged call_id "showcase-N"; --clear deletes only
 * those requests, their pools and their loan leads. Farmers are real and kept.
 *
 * Careful: the "proposed" pool this week has real phones. Pressing Confirm on it
 * places real Bolna calls (and uses credit).
 */
import { createServiceClient } from "../lib/supabase/service"
import { resolveVillage, loadPricesWithForecast, loadWarehouseForAdvice, saveSaleRequest } from "../lib/data/advise"
import { buildAdvice, toApiResponse } from "../lib/advise/build-advice"
import { getRainOutlook } from "../lib/data/weather"
import { rainNote } from "../lib/calc/rain"
import { adviseRequestId } from "../lib/advise/request-id"
import { CALC_CONFIG, CROPS, FORECAST_CONFIG } from "../lib/calc/config"
import { kolkataDate, kolkataISOWeek, kolkataSaleWeek } from "../lib/calc/time"

const CALL_ID_PREFIX = "showcase-"
const DAY_MS = 86_400_000
type Db = ReturnType<typeof createServiceClient>

// Where each phone's farmer lives. A farmer that already exists keeps its village.
const PLACES = [
  { name: "Mulbagal" },
  { name: "Srinivaspur" },
  { name: "Malur" },
  { taluk: "Malur", villageIndex: 9 }, // a village in Malur taluk, so ragi has a price
] as const

type LoanStatus = "interested" | "details_collected" | "documents_sent" | "sent_to_bank"
interface Plan {
  n: number
  who: 0 | 1 | 2 | 3
  crop: "tomato" | "ragi"
  qtl: number
  debt?: number
  quality: "good" | "medium" | "low"
  days: number
  weeksAgo: 0 | 1 | 2
  loan?: "yes" | "no"
  loanStatus?: LoanStatus
  pool?: { key: string; response: "pending" | "yes" | "no" }
}

const POOLS = [
  { key: "T1", status: "confirmed", weeksAgo: 2, pickupPlace: "Mulbagal bus stand", vehicle: "Tata 407" },
  { key: "R1", status: "confirmed", weeksAgo: 1, pickupPlace: "Malur APMC gate", vehicle: "Eicher 14 ft" },
  { key: "T2", status: "proposed", weeksAgo: 0 },
] as const

const PLANS: Plan[] = [
  // Two weeks ago: tomato truck pool Mulbagal + Srinivaspur, both went.
  { n: 1, who: 0, crop: "tomato", qtl: 15, quality: "good", days: 1, weeksAgo: 2, pool: { key: "T1", response: "yes" } },
  { n: 2, who: 1, crop: "tomato", qtl: 20, debt: 15000, quality: "medium", days: 2, weeksAgo: 2, pool: { key: "T1", response: "yes" } },
  // Last week: ragi truck pool from Malur to Bengaluru.
  { n: 3, who: 2, crop: "ragi", qtl: 30, quality: "good", days: 20, weeksAgo: 1, loan: "yes", loanStatus: "sent_to_bank", pool: { key: "R1", response: "yes" } },
  { n: 4, who: 3, crop: "ragi", qtl: 18, quality: "medium", days: 35, weeksAgo: 1, loan: "no", pool: { key: "R1", response: "yes" } },
  // Last week: sold alone.
  { n: 5, who: 0, crop: "tomato", qtl: 10, quality: "medium", days: 3, weeksAgo: 1 },
  { n: 6, who: 3, crop: "tomato", qtl: 14, quality: "low", days: 5, weeksAgo: 1 },
  // This week: open requests; T2 is a live proposed pool waiting for Confirm.
  { n: 7, who: 0, crop: "tomato", qtl: 12, debt: 20000, quality: "medium", days: 1, weeksAgo: 0, pool: { key: "T2", response: "pending" } },
  { n: 8, who: 1, crop: "tomato", qtl: 18, quality: "good", days: 2, weeksAgo: 0, pool: { key: "T2", response: "pending" } },
  { n: 9, who: 1, crop: "tomato", qtl: 8, quality: "low", days: 6, weeksAgo: 0 },
  { n: 10, who: 2, crop: "ragi", qtl: 22, quality: "medium", days: 30, weeksAgo: 0, loan: "yes", loanStatus: "details_collected" },
  { n: 11, who: 2, crop: "tomato", qtl: 9, quality: "good", days: 1, weeksAgo: 0 },
  { n: 12, who: 3, crop: "ragi", qtl: 35, debt: 25000, quality: "good", days: 40, weeksAgo: 0, loan: "yes", loanStatus: "documents_sent" },
  { n: 13, who: 3, crop: "ragi", qtl: 12, quality: "low", days: 15, weeksAgo: 0, loan: "yes", loanStatus: "interested" },
]

// Sample answers for leads past "interested" (what the loan agent would have collected).
const LOAN_DETAILS = {
  has_kcc: true,
  bank_name: "Canara Bank",
  land_tenure: "own",
  store_months: 3,
  overdue_loan: false,
} as const

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(name)
  return i === -1 ? undefined : process.argv[i + 1]
}

function addDays(isoDate: string, days: number): string {
  return new Date(Date.parse(`${isoDate}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10)
}

async function must(p: PromiseLike<{ error: unknown }>): Promise<void> {
  const { error } = await p
  if (error) throw error
}

function mask(phone: string): string {
  return `…${phone.slice(-4)}`
}

async function clearShowcase(supabase: Db): Promise<void> {
  const { data: reqs, error } = await supabase.from("sale_requests").select("id").like("call_id", `${CALL_ID_PREFIX}%`)
  if (error) throw error
  const reqIds = (reqs ?? []).map((r) => r.id)
  if (reqIds.length > 0) {
    const { data: members, error: mErr } = await supabase.from("pool_members").select("pool_id").in("sale_request_id", reqIds)
    if (mErr) throw mErr
    const poolIds = [...new Set((members ?? []).map((m) => m.pool_id))]
    if (poolIds.length > 0) {
      await must(supabase.from("pool_members").delete().in("pool_id", poolIds))
      await must(supabase.from("pools").delete().in("id", poolIds))
    }
    // loan_leads cascade on sale_request delete.
    await must(supabase.from("sale_requests").delete().in("id", reqIds))
  }
  console.log(`Cleared ${reqIds.length} showcase requests.`)
}

/** Existing farmer keeps its village and FPO; a new one gets `place`. */
async function farmerFor(supabase: Db, phone: string, fpoId: string, place: (typeof PLACES)[number]) {
  const { data: existing, error } = await supabase.from("farmers").select("id, village_id, fpo_id").eq("phone", phone).maybeSingle()
  if (error) throw error
  if (existing?.village_id) {
    if (existing.fpo_id !== fpoId) throw new Error(`farmer ${mask(phone)} belongs to another FPO`)
    const { data: v, error: vErr } = await supabase.from("villages").select("name, taluk").eq("id", existing.village_id).single()
    if (vErr) throw vErr
    const village = await resolveVillage({ supabase, villageName: v.name, ...(v.taluk ? { taluk: v.taluk } : {}) })
    return { farmerId: existing.id, village }
  }

  let village = null
  if ("name" in place) {
    village = await resolveVillage({ supabase, villageName: place.name })
  } else {
    const { data, error: nErr } = await supabase.from("villages").select("name").eq("taluk", place.taluk).order("name").limit(500)
    if (nErr) throw nErr
    const names = [...new Set((data ?? []).map((r) => r.name))]
    for (let i = 0; i < names.length && !village?.location; i++) {
      village = await resolveVillage({ supabase, villageName: names[(place.villageIndex * 37 + i) % names.length], taluk: place.taluk })
    }
  }
  if (!village?.location) throw new Error(`no village for ${mask(phone)}`)
  const { data: row, error: upErr } = await supabase
    .from("farmers")
    .upsert({ phone, village_id: village.id, fpo_id: fpoId }, { onConflict: "phone" })
    .select("id")
    .single()
  if (upErr) throw upErr
  return { farmerId: row.id, village }
}

async function seed(supabase: Db, fpoId: string, phones: string[]): Promise<void> {
  const today = new Date()
  const thisWeek = kolkataSaleWeek(today)
  const farmers = []
  for (let i = 0; i < 4; i++) {
    const f = await farmerFor(supabase, phones[i], fpoId, PLACES[i])
    if (!f.village?.location) throw new Error(`no location for ${mask(phones[i])}`)
    farmers.push(f)
    console.log(`farmer ${mask(phones[i])}: ${f.village.name}`)
  }

  const poolMembers = new Map<string, { requestId: string; qtl: number; crop: string; mandiId: string; response: string }[]>()
  const loanPlans: { requestId: string; status: LoanStatus }[] = []

  for (const plan of PLANS) {
    const { farmerId, village } = farmers[plan.who]
    const { lat, lng } = village!.location!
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
      console.log(`skip ${plan.n}: no ${plan.crop} price near ${village!.name}`)
      continue
    }
    const [localMandi, ...farCandidates] = prices
    const debt = plan.debt ?? 0
    const [warehouse, rainOutlook] = await Promise.all([
      CROPS[plan.crop].storable ? loadWarehouseForAdvice({ supabase, lat, lng }) : undefined,
      getRainOutlook({ supabase, district: village!.district, fromDate: kolkataDate(today), days: CALC_CONFIG.RAIN_OUTLOOK_DAYS }).catch(() => null),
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
      daysSinceHarvest: plan.days,
      today,
    })
    const callId = `${CALL_ID_PREFIX}${plan.n}`
    const requestId = adviseRequestId(callId)
    const body = toApiResponse({
      requestId,
      crop: plan.crop,
      qtl: plan.qtl,
      localMandi,
      advice,
      quality: plan.quality,
      daysSinceHarvest: plan.days,
      rain: rainNote(rainOutlook),
      smsQueued: false,
    })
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
      daysSinceHarvest: plan.days,
      options: body,
    })

    const loan = body.storage_note && plan.loan ? plan.loan : "not_asked"
    const went = plan.pool?.response === "yes"
    const createdAt =
      plan.weeksAgo === 0
        ? new Date(today.getTime() - (plan.n % 7) * 3_600_000)
        : new Date(Date.parse(`${saleWeek}T04:30:00Z`) + (plan.n % 5) * (DAY_MS / 5) + DAY_MS)
    await must(
      supabase
        .from("sale_requests")
        .update({
          pool_interest: !!plan.pool,
          status: plan.weeksAgo === 0 ? "open" : went ? "pooled" : "closed",
          call_duration_s: 80 + ((plan.n * 37) % 70),
          loan_interest: loan, // "yes" fires the create_loan_lead trigger
          created_at: createdAt.toISOString(),
        })
        .eq("id", requestId)
    )
    if (loan === "yes" && plan.loanStatus) loanPlans.push({ requestId, status: plan.loanStatus })

    if (plan.pool) {
      const pooled = body.options.find((o) => o.id === "sell_far_pooled") ?? body.options.find((o) => o.id === "sell_far_alone")
      const mandi = prices.find((p) => p.mandi_name === pooled?.mandi) ?? farCandidates[0] ?? localMandi
      const list = poolMembers.get(plan.pool.key) ?? []
      list.push({ requestId, qtl: plan.qtl, crop: plan.crop, mandiId: mandi.mandi_id, response: plan.pool.response })
      poolMembers.set(plan.pool.key, list)
    }
    console.log(`seeded ${plan.n}: ${plan.crop} ${plan.qtl} qtl, ${village!.name}, ${plan.weeksAgo} wk ago, loan ${loan}`)
  }

  for (const pool of POOLS) {
    const members = poolMembers.get(pool.key)
    if (!members || members.length < 2) {
      console.log(`pool ${pool.key}: skipped (${members?.length ?? 0} members)`)
      continue
    }
    const saleWeek = addDays(thisWeek, -7 * pool.weeksAgo)
    const final = pool.status !== "proposed"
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
        pickup_date: final ? addDays(saleWeek, 3) : null,
        pickup_place: final ? pool.pickupPlace : null,
        vehicle_note: final ? pool.vehicle : null,
        created_at: (final ? new Date(Date.parse(`${saleWeek}T09:00:00Z`) + DAY_MS) : new Date(today.getTime() - 3_600_000)).toISOString(),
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
          responded_at: m.response === "pending" ? null : respondedAt,
        }))
      )
    )
    console.log(`pool ${pool.key}: ${pool.status}, ${members.length} members`)
  }

  for (const lp of loanPlans) {
    if (lp.status === "interested") continue
    await must(
      supabase
        .from("loan_leads")
        .update({ status: lp.status, ...LOAN_DETAILS })
        .eq("sale_request_id", lp.requestId)
    )
  }
  console.log(`Done. Loan leads: ${loanPlans.length}.`)
}

async function main() {
  const supabase = createServiceClient()
  const args = process.argv.slice(2)
  if (args.includes("--reset") || args.includes("--clear")) await clearShowcase(supabase)
  if (args.includes("--clear")) return

  const fpoId = arg("--fpo")
  const phones = (arg("--phones") ?? "").split(",").map((p) => p.trim()).filter(Boolean)
  if (!fpoId || phones.length !== 4 || phones.some((p) => !/^\+91\d{10}$/.test(p))) {
    throw new Error("need --fpo <id> and --phones with 4 numbers in +91XXXXXXXXXX form")
  }
  const { count } = await supabase.from("sale_requests").select("id", { count: "exact", head: true }).like("call_id", `${CALL_ID_PREFIX}%`)
  if (!args.includes("--reset") && (count ?? 0) > 0) {
    console.log("Showcase data already present. Use --reset to rebuild it.")
    return
  }
  await seed(supabase, fpoId, phones)
}

main().catch((err) => {
  console.error("seed-showcase failed:", err instanceof Error ? err.message : err)
  process.exit(1)
})
