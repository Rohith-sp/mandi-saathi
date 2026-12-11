/**
 * SMS message templates in Kannada + numerals.
 * All templates kept within 3 UCS-2 segments. A single UCS-2 SMS holds 70
 * characters; a multi-part one holds 67 per part, so 3 parts = 201 characters.
 */

const MAX_CHARS = 3 * 67
// The Kannada advice SMS may use a 4th part so all three spoken options fit.
const ADVICE_KN_MAX_CHARS = 4 * 67

/** Number of UCS-2 SMS parts for a body of this length. */
export function ucs2Segments(length: number): number {
  return length <= 70 ? 1 : Math.ceil(length / 67)
}

export interface SmsTemplate {
  kind: "advice" | "pool_confirm"
  to: string
  body: string
  segments: number
}

const CROP_KN: Record<string, string> = { ragi: "ರಾಗಿ", tomato: "ಟೊಮೇಟೊ", tur: "ತೊಗರಿ" }
const CROP_EN: Record<string, string> = { ragi: "Ragi", tomato: "Tomato", tur: "Tur" }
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

function optionLabelEn(o: AdviceSmsOption): string {
  const town = (o.mandi ?? "").replace(/\s*APMC\s*/g, " ").trim()
  switch (o.id) {
    case "sell_local":
      return `Sell at ${town} mandi`
    case "sell_far_alone":
      return `Sell at ${town} mandi, alone`
    case "sell_far_pooled":
      return `Shared truck to ${town} mandi`
    case "store_loan":
      return "Store in warehouse, take loan, sell in about a month"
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

/** GSM-7 parts: 160 chars single, 153 per part when split. */
export function gsm7Segments(length: number): number {
  return length <= 160 ? 1 : Math.ceil(length / 153)
}

/**
 * The same advice in English, plain GSM-7 text only ("Rs", no ₹) so it stays
 * cheap: ≤ 3 parts = 459 chars. Sent right after the Kannada SMS.
 */
export function adviceSmsTemplateEn(inputs: AdviceSmsInputs): SmsTemplate {
  const { to, crop, quantityQtls, options, poolAvailable } = inputs
  const head = `Mandi Saathi: ${CROP_EN[crop] ?? crop}, ${quantityQtls} quintal\n`
  const tail = `${poolAvailable ? "\nShared truck possible. Your FPO will call you." : ""}\nThese are estimates. The decision is yours.`
  const lines = options
    .slice(0, 3)
    .map((o) => `${optionLabelEn(o)}: Rs ${o.sayAmountRs.toLocaleString("en-IN")} (${o.confidence} confidence)`)
  const body = fitBody(head, lines, tail, 3 * 153, "...")
  return { kind: "advice", to, body, segments: gsm7Segments(body.length) }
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
 * Validate segment count: advice SMS up to 4 parts, others up to 3.
 */
export function validateTemplate(template: SmsTemplate): { ok: boolean; segments: number } {
  const limit = template.kind === "advice" ? 4 : 3
  return { ok: template.segments <= limit, segments: template.segments }
}
