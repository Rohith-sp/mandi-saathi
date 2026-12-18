/**
 * SMS message templates in Kannada + numerals.
 * All templates kept within 3 UCS-2 segments. A single UCS-2 SMS holds 70
 * characters; a multi-part one holds 67 per part, so 3 parts = 201 characters.
 */

import { CALC_CONFIG } from "../calc/config"

const MAX_CHARS = 3 * 67
// The Kannada advice SMS may use a 4th part so all three spoken options fit.
const ADVICE_KN_MAX_CHARS = 4 * 67

/** Number of UCS-2 SMS parts for a body of this length. */
export function ucs2Segments(length: number): number {
  return length <= 70 ? 1 : Math.ceil(length / 67)
}

export interface SmsTemplate {
  kind: "advice" | "pool_confirm" | "loan" | "weather"
  to: string
  body: string
  segments: number
}

// Mango spelling needs Kannada review. Tur is kept for old requests.
const CROP_KN: Record<string, string> = { ragi: "ರಾಗಿ", tomato: "ಟೊಮೇಟೊ", tur: "ತೊಗರಿ", mango: "ಮಾವು" }
const CONFIDENCE_KN: Record<string, string> = {
  high: "ಹೆಚ್ಚು ಖಚಿತ",
  medium: "ಸ್ವಲ್ಪ ಖಚಿತ",
  low: "ಅಷ್ಟು ಖಚಿತ ಇಲ್ಲ",
}

/**
 * Kannada spelling of each seeded mandi's town, keyed by `mandis.name`
 * (data.gov.in spelling). Unknown names fall back to the stored name.
 * TODO: move to a `mandis.name_kn` column and have a native speaker check it.
 */
const MANDI_KN: Record<string, string> = {
  "APMC Hubballi": "ಹುಬ್ಬಳ್ಳಿ",
  "Bangarpet APMC": "ಬಂಗಾರಪೇಟೆ",
  "Bengaluru APMC": "ಬೆಂಗಳೂರು",
  "Chickkaballapura APMC": "ಚಿಕ್ಕಬಳ್ಳಾಪುರ",
  "Chintamani APMC": "ಚಿಂತಾಮಣಿ",
  "Doddaballapur APMC": "ದೊಡ್ಡಬಳ್ಳಾಪುರ",
  "Hoskote APMC": "ಹೊಸಕೋಟೆ",
  "Kolar APMC": "ಕೋಲಾರ",
  "Malur APMC": "ಮಾಲೂರು",
  "Mulbagal APMC": "ಮುಳಬಾಗಿಲು",
  "Srinivasapur APMC": "ಶ್ರೀನಿವಾಸಪುರ",
}

export interface AdviceSmsOption {
  id: string
  mandi?: string
  sayAmountRs: number
  confidence: string
}

interface AdviceSmsInputs {
  to: string
  crop: string
  quantityQtls: number
  options: AdviceSmsOption[]
  poolAvailable: boolean
}

function optionLabelKn(o: AdviceSmsOption): string {
  const town = o.mandi ? (MANDI_KN[o.mandi] ?? o.mandi) : ""
  switch (o.id) {
    case "sell_local":
      return `${town} ಮಂಡಿಯಲ್ಲಿ`
    case "sell_far_alone":
      return `${town} ಮಂಡಿ, ನೀವೊಬ್ಬರೇ`
    case "sell_far_pooled":
      return `${town}ಗೆ ಹಂಚಿಕೆ ಲಾರಿ`
    case "store_loan":
      return "ಗೋದಾಮು, ಸಾಲ, 1 ತಿಂಗಳ ನಂತರ ಮಾರಾಟ"
    default:
      return town
  }
}

/**
 * Numbered option lines between a fixed head and tail. Drops the lowest
 * options until the body fits; the tail (pool note + "decision is yours")
 * is never cut.
 */
function fitBody(head: string, lines: string[], tail: string, maxChars: number, ellipsis: string): string {
  const numbered = () => lines.map((l, i) => `${i + 1}. ${l}`).join("\n")
  while (lines.length > 1 && (head + numbered() + tail).length > maxChars) lines.pop()
  let middle = numbered()
  const room = maxChars - head.length - tail.length
  if (middle.length > room) middle = middle.slice(0, Math.max(0, room - ellipsis.length)) + ellipsis
  return head + middle + tail
}

/**
 * Advice SMS in Kannada only (Unicode, ≤ 4 parts = 268 chars, so all three
 * spoken options fit): crop, quantity,
 * the spoken options with amount and confidence, the pool note and the
 * no-recommendation closing.
 */
export function adviceSmsTemplate(inputs: AdviceSmsInputs): SmsTemplate {
  const { to, crop, quantityQtls, options, poolAvailable } = inputs
  const head = `ಮಂಡಿ ಸಾಥಿ: ${CROP_KN[crop] ?? crop} ${quantityQtls} ಕ್ವಿಂಟಾಲ್\n`
  const tail = `${poolAvailable ? "\nಹಂಚಿಕೆ ಲಾರಿಗೆ ರೈತ ಸಂಘ ಕರೆ ಮಾಡುತ್ತೆ." : ""}\nನಿರ್ಧಾರ ನಿಮ್ಮದು.`
  const lines = options
    .slice(0, 3)
    .map((o) => `${optionLabelKn(o)} ₹${o.sayAmountRs.toLocaleString("en-IN")} (${CONFIDENCE_KN[o.confidence] ?? o.confidence})`)
  const body = fitBody(head, lines, tail, ADVICE_KN_MAX_CHARS, "…")
  return { kind: "advice", to, body, segments: ucs2Segments(body.length) }
}

/**
 * Loan SMS (Kannada only, <= 4 UCS-2 parts): sent after the call when the
 * farmer said yes to the warehouse-loan question. Crop, quantity, warehouse,
 * loan, interest and storage charge for STORE_MONTHS; when the lot alone is
 * under the loan minimum, how much must be stored together. A warehouse with no
 * published fee gets "fee not confirmed" and the proxy amount as an estimate,
 * never as that warehouse's fee. Ends with the
 * no-recommendation line. Wording needs Kannada review.
 */
export function loanSmsTemplate(inputs: {
  to: string
  crop: string
  quantityQtls: number
  warehouse: string
  loanRs: number
  interestRs: number
  storageChargeRs: number
  storageChargeConfirmed: boolean
  loanEligibleAlone: boolean
  poolQtyForLoan: number
}): SmsTemplate {
  const { to, crop, quantityQtls, warehouse, loanRs, interestRs, storageChargeRs } = inputs
  const rs = (n: number) => `₹${n.toLocaleString("en-IN")}`
  const months = CALC_CONFIG.STORE_MONTHS
  const lines = [
    `ಮಂಡಿ ಸಾಥಿ ಸಾಲ: ${CROP_KN[crop] ?? crop} ${quantityQtls} ಕ್ವಿಂಟಾಲ್`,
    `ಗೋದಾಮು: ${warehouse}`,
    `ಸಾಲ ಸುಮಾರು ${rs(loanRs)}`,
    `ಬಡ್ಡಿ (${months} ತಿಂಗಳು) ${rs(interestRs)}`,
    inputs.storageChargeConfirmed
      ? `ಗೋದಾಮು ಶುಲ್ಕ (${months} ತಿಂಗಳು) ${rs(storageChargeRs)}`
      : `ಗೋದಾಮು ಶುಲ್ಕ ಖಚಿತವಿಲ್ಲ; ಅಂದಾಜು (${months} ತಿಂಗಳು) ${rs(storageChargeRs)}`,
  ]
  if (!inputs.loanEligibleAlone) {
    lines.push(
      `ಕನಿಷ್ಠ ₹1 ಲಕ್ಷ ಸಾಲಕ್ಕೆ ಸುಮಾರು ${inputs.poolQtyForLoan} ಕ್ವಿಂಟಾಲ್ ಒಟ್ಟಾಗಿ ಇಡಬೇಕು; ರೈತ ಸಂಘ ಸಹಾಯ ಮಾಡುತ್ತೆ.`
    )
  }
  lines.push("ನಿರ್ಧಾರ ನಿಮ್ಮದು.")
  const body = lines.join("\n")
  return { kind: "loan", to, body, segments: ucs2Segments(body.length) }
}

/**
 * Pool confirmation SMS: date, place, vehicle/warehouse details.
 * `crop` is the Kannada crop name (crops.name_kn), not the crop id.
 * `warehouseName` is the bare name; the label is added here.
 * No reply prompt: there is no inbound SMS channel.
 */
export function poolConfirmSmsTemplate(inputs: {
  to: string
  crop: string
  pickupDate: string
  pickupPlace: string
  vehicleNote?: string
  warehouseName?: string
}): SmsTemplate {
  const { to, crop, pickupDate, pickupPlace, vehicleNote, warehouseName } = inputs

  const lines = [
    `ಮಂಡಿ ಸಾಥಿ ಹಂಚಿಕೆ: ${crop}`,
    `ದಿನಾಂಕ: ${pickupDate}`,
    `ಸ್ಥಳ: ${pickupPlace}`,
  ]
  if (vehicleNote) lines.push(`ವಾಹನ: ${vehicleNote}`)
  if (warehouseName) lines.push(`ಗೋದಾಮು: ${warehouseName}`)

  let body = lines.join("\n")

  if (body.length > MAX_CHARS) {
    body = body.slice(0, MAX_CHARS - 1) + "…"
  }

  return {
    kind: "pool_confirm",
    to,
    body,
    segments: ucs2Segments(body.length),
  }
}

/**
 * Validate segment count: advice and loan SMS up to 4 parts, others up to 3.
 */
export function validateTemplate(template: SmsTemplate): { ok: boolean; segments: number } {
  const limit = template.kind === "advice" || template.kind === "loan" ? 4 : 3
  return { ok: template.segments <= limit, segments: template.segments }
}

export interface WeatherWarningDay {
  /** YYYY-MM-DD, IST. */
  date: string
  rainMm: number
}

const WEATHER_MAX_DAYS_LISTED = 3

function ddmm(date: string): string {
  const [, m, d] = date.split("-")
  return `${d}/${m}`
}

/**
 * Heavy-rain warning from the stored forecast: Kannada line plus a short English line,
 * within 3 UCS-2 parts. Lists up to 3 heavy days (date and mm, rounded) and "+n" for more.
 * The district keeps its stored (English) spelling. Kannada wording needs native review.
 */
export function weatherWarningSms({
  to,
  district,
  heavyDays,
}: {
  to: string
  district: string
  heavyDays: WeatherWarningDay[]
}): SmsTemplate {
  const shown = heavyDays.slice(0, WEATHER_MAX_DAYS_LISTED)
  const extra = heavyDays.length - shown.length
  const list =
    shown.map((d) => `${ddmm(d.date)} ${Math.round(d.rainMm)}mm`).join(", ") +
    (extra > 0 ? ` +${extra}` : "")
  const body = [
    `ಮಳೆ ಎಚ್ಚರಿಕೆ ${district}: ಭಾರಿ ಮಳೆ ${list}. ಬೆಳೆ ಮುಚ್ಚಿ.`,
    `Heavy rain ${list}. Cover crop.`,
  ].join("\n")
  return { kind: "weather", to, body, segments: ucs2Segments(body.length) }
}

/**
 * SMS after the loan agent has collected the farmer's details. The estimated loan and the
 * warehouse come from the DB (the engine's storage_note), never from the call. Lines for
 * unknown values are left out. Kannada plus a short English line; wording needs native review.
 */
export function loanDetailsSmsTemplate(inputs: {
  to: string
  estimatedLoanRs: number | null
  warehouse: string | null
  hasKcc: boolean | null
}): { kind: "loan_details"; to: string; body: string; segments: number } {
  const rs = (n: number) => `₹${n.toLocaleString("en-IN")}`
  const kcc = inputs.hasKcc === false ? "" : ", KCC (ಇದ್ದರೆ)"
  const lines = ["ಮಂಡಿ ಸಾಥಿ ಸಾಲ: ವಿವರ ಸಿಕ್ಕಿದೆ."]
  if (inputs.estimatedLoanRs != null) lines.push(`ಅಂದಾಜು ಸಾಲ ${rs(inputs.estimatedLoanRs)}`)
  if (inputs.warehouse) lines.push(`ಗೋದಾಮು: ${inputs.warehouse}`)
  lines.push(
    `ದಾಖಲೆ: ಆಧಾರ್, RTC/ಪಹಣಿ, ಪಾಸ್‌ಬುಕ್${kcc}`,
    "ರೈತ ಸಂಘ ಸಂಪರ್ಕಿಸುತ್ತದೆ. ಮೊತ್ತ, ಬಡ್ಡಿ ಬ್ಯಾಂಕ್ ಅವಲಂಬಿತ.",
    `Docs: Aadhaar, RTC, passbook${inputs.hasKcc === false ? "" : ", KCC"}. FPO will call. Amount, rate depend on bank.`,
  )
  const body = lines.join("\n")
  return { kind: "loan_details", to: inputs.to, body, segments: ucs2Segments(body.length) }
}
