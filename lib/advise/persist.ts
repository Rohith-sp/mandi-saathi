import "server-only"

import type { createServiceClient } from "../supabase/server"
import { saveSaleRequest, upsertFarmer } from "../data/advise"
import { sendSms } from "../sms/client"
import { adviceSmsTemplate } from "../sms/templates"
import type { AdviceResult } from "./build-advice"

/**
 * Side effects of /api/advise, run after the response is sent (next/server
 * `after`). Upserts the farmer, saves the sale request, then sends the Kannada advice SMS.
 * Never throws: DB errors are logged (no phone/debt), SMS failures are
 * logged to sms_log by sendSms.
 */
export async function persistAdvice({
  supabase,
  requestId,
  callId,
  callerPhone,
  villageId,
  fpoId,
  crop,
  qtl,
  debt,
  lat,
  lng,
  advice,
  quality,
  daysSinceHarvest,
  responseBody,
}: {
  supabase: ReturnType<typeof createServiceClient>
  requestId: string
  callId: string | null
  callerPhone: string
  villageId: string
  fpoId: string | null
  crop: string
  qtl: number
  debt: number
  lat: number
  lng: number
  advice: AdviceResult
  quality: string | null
  daysSinceHarvest: number | null
  responseBody: object
}): Promise<void> {
  let farmerId: string | undefined
  try {
    farmerId = await upsertFarmer({ supabase, phone: callerPhone, villageId, fpoId })
    await saveSaleRequest({
      supabase,
      id: requestId,
      farmerId,
      fpoId,
      callId,
      cropId: crop,
      quantityQtls: qtl,
      debtRupees: debt,
      lat,
      lng,
      saleWeek: advice.saleWeek,
      options: responseBody,
      quality,
      daysSinceHarvest,
    })
  } catch (err) {
    console.error("advise persist failed:", err instanceof Error ? err.message : "unknown")
  }

  const smsInputs = {
    to: callerPhone,
    crop,
    quantityQtls: qtl,
    options: advice.ranked.spoken.map((o) => ({
      id: o.id,
      mandi: o.id === "store_loan" ? undefined : o.mandi,
      sayAmountRs: o.sayAmountRs,
      confidence: o.confidence,
    })),
    poolAvailable: advice.ranked.poolAvailable,
  }
  try {
    // One advice SMS, Kannada only. The loan SMS goes after the call, on a yes.
    const template = adviceSmsTemplate(smsInputs)
    await sendSms({ to: callerPhone, body: template.body, kind: "advice", farmerId, supabase })
  } catch (err) {
    console.error("advise sms failed:", err instanceof Error ? err.message : "unknown")
  }
}
