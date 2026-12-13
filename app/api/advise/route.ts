import { NextResponse, after } from "next/server"
import { z, ZodError } from "zod"
import { checkBolnaSecret } from "@/lib/auth"
import { createServiceClient } from "@/lib/supabase/server"
import { maskPhone } from "@/lib/data/mask"
import {
  resolveVillage,
  loadPricesWithForecast,
  loadOpenRequestsForPool,
  loadWarehouseForAdvice,
} from "@/lib/data/advise"
import { CALC_CONFIG, CROPS, FORECAST_CONFIG, SUPPORTED_CROPS } from "@/lib/calc/config"
import { buildAdvice, toApiOption, type ApiOption } from "@/lib/advise/build-advice"
import { persistAdvice } from "@/lib/advise/persist"
import { adviseRequestId } from "@/lib/advise/request-id"
import { kolkataDate, kolkataISOWeek, kolkataSaleWeek, kolkataMonth } from "@/lib/calc/time"
import { rainNote, type RainOutlook } from "@/lib/calc/rain"
import { getRainOutlook } from "@/lib/data/weather"

// Bolna sends "" (or "None"/"null") for a parameter the agent left empty.
const optionalHint = z.preprocess((v) => {
  if (typeof v !== "string") return v ?? undefined
  const t = v.trim()
  return t === "" || /^(none|null|undefined)$/i.test(t) ? undefined : t
}, z.string().min(1).optional())

// Skippable questions: an empty or unrecognised answer means "not asked".
const quality = z.preprocess((v) => {
  const t = typeof v === "string" ? v.trim().toLowerCase() : ""
  return ["good", "medium", "low"].includes(t) ? t : undefined
}, z.enum(["good", "medium", "low"]).optional())
const daysSinceHarvest = z.preprocess((v) => {
  if (typeof v === "string" && v.trim() === "") return undefined
  const n = Number(v)
  return v === undefined || v === null || !Number.isFinite(n) || n < 0 ? undefined : Math.round(n)
}, z.number().int().nonnegative().max(365).optional())

const adviseSchema = z.object({
  crop: z.string().trim().toLowerCase().min(1),
  quantity_quintals: z.coerce.number().positive().max(CALC_CONFIG.MAX_QUANTITY_QTLS), // Bolna sends strings
  village: z.string().trim().min(1),
  taluk: optionalHint, // optional hints; narrow same-name villages
  district: optionalHint,
  quality,
  days_since_harvest: daysSinceHarvest,
  debt_rupees: z.coerce.number().nonnegative().default(0),
  caller_phone: z.string().trim().optional(),
  call_id: z.string().trim().optional(),
})

export const runtime = "nodejs"

export async function POST(req: Request) {
  const start = Date.now() // latency logging only, not business logic

  // 1. Auth: Bolna secret
  if (!checkBolnaSecret(req.headers.get("x-api-secret"), process.env.BOLNA_TOOL_SECRET)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 })
  }

  // 2. Parse + validate
  let body: z.infer<typeof adviseSchema>
  try {
    body = adviseSchema.parse(await req.json())
  } catch (err) {
    const isQuantityError =
      err instanceof ZodError &&
      err.issues.some((issue) => issue.path.includes("quantity_quintals"))
    return NextResponse.json(
      { error: isQuantityError ? "invalid_quantity" : "invalid_body" },
      { status: 400 }
    )
  }

  const { crop, quantity_quintals: qtl, village, taluk, district, debt_rupees: debt, quality: grade, days_since_harvest: daysSinceHarvest } = body
  const callerPhone = body.caller_phone || null
  const callId = body.call_id || null
  const requestId = adviseRequestId(callId) // stable across Bolna retries

  // 3. Crop
  if (!SUPPORTED_CROPS.includes(crop)) {
    return NextResponse.json({ status: "unsupported_crop", supported_crops: SUPPORTED_CROPS })
  }

  const supabase = createServiceClient()

  // 4. Village (round trip 1)
  const resolved = await resolveVillage({ supabase, villageName: village, district, taluk })
  if (!resolved?.location) {
    return NextResponse.json({ status: "needs_clarification", field: "village" })
  }
  const { lat, lng } = resolved.location

  // 5. Load data, own DB only (round trip 2, parallel)
  const today = new Date()
  const saleWeek = kolkataSaleWeek(today)
  const [{ prices, localForecast }, openRequests, warehouse, rainOutlook] = await Promise.all([
    loadPricesWithForecast({
      supabase,
      cropId: crop,
      lat,
      lng,
      maxDistanceKm: CALC_CONFIG.FAR_MANDI_MAX_KM,
      staleDays: CALC_CONFIG.PRICE_STALE_DAYS,
      isoWeek: kolkataISOWeek(today),
      horizonWeeks: FORECAST_CONFIG.HORIZON_WEEKS,
    }),
    loadOpenRequestsForPool({
      supabase,
      cropId: crop,
      saleWeek,
      lat,
      lng,
      radiusKm: CALC_CONFIG.POOL_RADIUS_KM,
      excludeCallId: callId,
    }),
    CROPS[crop].storable ? loadWarehouseForAdvice({ supabase, lat, lng }) : undefined,
    // Weather never fails advice: no outlook -> no rain_note.
    getRainOutlook({
      supabase,
      district: resolved.district,
      fromDate: kolkataDate(today),
      days: CALC_CONFIG.RAIN_OUTLOOK_DAYS,
    }).catch((): RainOutlook | null => null),
  ])
  const rain = rainNote(rainOutlook)
  if (prices.length === 0) {
    // No fresh price: out of season for a seasonal crop is its own spoken status.
    const season = CROPS[crop].seasonMonths
    if (season && !season.includes(kolkataMonth(today))) {
      return NextResponse.json({ status: "off_season", crop })
    }
    return NextResponse.json({ status: "no_price" })
  }

  const [localMandi, ...farCandidates] = prices // nearest first

  // 6. Pure calc
  const advice = buildAdvice({
    crop,
    qtl,
    debt,
    localMandi,
    farCandidates,
    forecast: localForecast,
    warehouse,
    openRequests,
    quality: grade,
    daysSinceHarvest,
    today,
  })

  // All options, sorted by net, each with its spoken flag (API.md, CALC_SPEC §5)
  const options: ApiOption[] = advice.ranked.all.map((o) => toApiOption(o, localMandi))
  const apiDebtNote = advice.debtNote
    ? {
        gap_per_qtl: advice.debtNote.gapPerQtls,
        best_option_id: advice.debtNote.bestOptionId,
        ...(advice.debtNote.bestOptionId === "store_loan" &&
        advice.debtNote.loanCoversDebt !== undefined
          ? { loan_covers_debt: advice.debtNote.loanCoversDebt }
          : {}),
      }
    : null

  const responseBody = {
    status: "ok" as const,
    request_id: requestId,
    crop,
    quantity_quintals: qtl,
    options,
    pool_available: advice.ranked.poolAvailable,
    quality: grade ?? null,
    days_since_harvest: daysSinceHarvest ?? null,
    freshness_note:
      advice.freshness && advice.freshness.removed.length > 0
        ? {
            days_since_harvest: advice.freshness.daysSinceHarvest,
            shelf_life_days: advice.freshness.shelfLifeDays,
            removed_option_ids: advice.freshness.removed,
          }
        : null,
    debt_note: apiDebtNote,
    storage_note: advice.storageNote
      ? {
          warehouse: advice.storageNote.warehouse,
          distance_km: advice.storageNote.distanceKm,
          loan_rupees: advice.storageNote.loanRs,
          interest_rupees: advice.storageNote.interestRs,
          storage_charge_rupees: advice.storageNote.storageChargeRs,
          pool_qty_for_loan: advice.storageNote.poolQtyForLoan,
          loan_eligible_alone: advice.storageNote.loanEligibleAlone,
          ...(advice.storageNote.loanCoversDebt !== undefined
            ? { loan_covers_debt: advice.storageNote.loanCoversDebt }
            : {}),
          say: advice.storageNote.say,
        }
      : null,
    rain_note: rain
      ? {
          district: rain.district,
          heavy_rain_dates: rain.heavyRainDates,
          total_mm: rain.totalMm,
          say: rain.say,
        }
      : null,
    sms_queued: Boolean(callerPhone),
  }

  // 7. Side effects after the response: farmer upsert, sale_request save, SMS.
  //    farmers.id is a NOT NULL FK on sale_requests, so only with caller_phone.
  //    Failures are logged inside persistAdvice and never affect the response.
  if (callerPhone) {
    after(() =>
      persistAdvice({
        supabase,
        requestId,
        callId,
        callerPhone,
        villageId: resolved.id,
        fpoId: resolved.fpo_id,
        crop,
        qtl,
        debt,
        lat,
        lng,
        advice,
        quality: grade ?? null,
        daysSinceHarvest: daysSinceHarvest ?? null,
        responseBody,
      })
    )
  }

  console.log(
    `/api/advise ${maskPhone(callerPhone ?? undefined)} crop=${crop} qtl=${qtl} latency=${Date.now() - start}ms`
  )

  return NextResponse.json(responseBody)
}
