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
import { kolkataISOWeek, kolkataSaleWeek } from "@/lib/calc/time"

// Bolna sends "" (or "None"/"null") for a parameter the agent left empty.
const optionalHint = z.preprocess((v) => {
  if (typeof v !== "string") return v ?? undefined
  const t = v.trim()
  return t === "" || /^(none|null|undefined)$/i.test(t) ? undefined : t
}, z.string().min(1).optional())

const adviseSchema = z.object({
  crop: z.string().trim().toLowerCase().min(1),
  quantity_quintals: z.coerce.number().positive().max(CALC_CONFIG.MAX_QUANTITY_QTLS), // Bolna sends strings
  village: z.string().trim().min(1),
  taluk: optionalHint, // optional hints; narrow same-name villages
  district: optionalHint,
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

  const { crop, quantity_quintals: qtl, village, taluk, district, debt_rupees: debt } = body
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
  const [{ prices, localForecast }, openRequests, warehouse] = await Promise.all([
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
  ])
  if (prices.length === 0) return NextResponse.json({ status: "no_price" })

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
    debt_note: apiDebtNote,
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
        responseBody,
      })
    )
  }

  console.log(
    `/api/advise ${maskPhone(callerPhone ?? undefined)} crop=${crop} qtl=${qtl} latency=${Date.now() - start}ms`
  )

  return NextResponse.json(responseBody)
}
