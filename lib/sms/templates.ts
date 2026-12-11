/**
 * SMS message templates in Kannada + numerals.
 * All templates kept within 3 UCS-2 segments. A single UCS-2 SMS holds 70
 * characters; a multi-part one holds 67 per part, so 3 parts = 201 characters.
 */

const MAX_CHARS = 3 * 67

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
const CONFIDENCE_KN: Record<string, string> = {
  high: "ಹೆಚ್ಚು ಖಚಿತ",
  medium: "ಸ್ವಲ್ಪ ಖಚಿತ",
  low: "ಅಷ್ಟು ಖಚಿತ ಇಲ್ಲ",
}

export interface AdviceSmsOption {
  id: string
  mandi?: string
  sayAmountRs: number
  confidence: string
}

/** Kannada label for an option. Mandi names stay as stored (data.gov.in spelling). */
function optionLabelKn(o: AdviceSmsOption): string {
  switch (o.id) {
    case "sell_local":
      return `${o.mandi} ಮಂಡಿಯಲ್ಲಿ ಮಾರಾಟ`
    case "sell_far_alone":
      return `${o.mandi} ಮಂಡಿ (ಒಬ್ಬರೇ)`
    case "sell_far_pooled":
      return `${o.mandi}ಗೆ ಹಂಚಿಕೆ ಲಾರಿ`
    case "store_loan":
      return "ಗೋದಾಮು + ಸಾಲ, ಸುಮಾರು 1 ತಿಂಗಳು"
    default:
      return o.mandi ?? o.id
  }
}

/**
 * Advice SMS, all in Kannada: crop, quantity, the spoken options with amount
 * and confidence, the pool note and the no-recommendation closing.
 * Fits 3 UCS-2 parts (201 chars): drops the lowest options first, never the closing.
 */
export function adviceSmsTemplate(inputs: {
  to: string
  crop: string
  quantityQtls: number
  options: AdviceSmsOption[]
  poolAvailable: boolean
}): SmsTemplate {
  const { to, crop, quantityQtls, options, poolAvailable } = inputs

  const head = `ಮಂಡಿ ಸಾಥಿ: ${CROP_KN[crop] ?? crop} ${quantityQtls} ಕ್ವಿಂಟಾಲ್\n`
  // The pool line and the no-recommendation closing are never cut.
  const tail = `${poolAvailable ? "\nಹಂಚಿಕೆ ಲಾರಿ ಸಾಧ್ಯ, FPO ಕರೆ ಮಾಡುತ್ತೆ." : ""}\nನಿರ್ಧಾರ ನಿಮ್ಮದು.`
  const lines = options
    .slice(0, 3)
    .map(
      (o) =>
        `${optionLabelKn(o)}: ₹${o.sayAmountRs.toLocaleString("en-IN")} (${CONFIDENCE_KN[o.confidence] ?? o.confidence})`,
    )

  // Drop the lowest-ranked options until the message fits in 3 parts.
  while (lines.length > 1 && (head + lines.join("\n") + tail).length > MAX_CHARS) lines.pop()
  let middle = lines.join("\n")
  const room = MAX_CHARS - head.length - tail.length
  if (middle.length > room) middle = middle.slice(0, Math.max(0, room - 1)) + "…"

  const body = head + middle + tail
  return {
    kind: "advice",
    to,
    body,
    segments: ucs2Segments(body.length),
  }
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
 * Validate that a template fits within 3 UCS-2 segments.
 */
export function validateTemplate(template: SmsTemplate): { ok: boolean; segments: number } {
  return { ok: template.segments <= 3, segments: template.segments }
}
