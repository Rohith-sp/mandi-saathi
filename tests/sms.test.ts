import { describe, it, expect } from "vitest"
import { adviceSmsTemplate, poolConfirmSmsTemplate, validateTemplate } from "../lib/sms/templates"
import { twilioErrorCode } from "../lib/sms/client"

describe("SMS templates", () => {
  describe("adviceSmsTemplate", () => {
    const template = adviceSmsTemplate({
      to: "+919999999999",
      crop: "ragi",
      quantityQtls: 15,
      options: [
        { label: "Sell at Kolar", sayAmountRs: 28900, confidence: "high" },
        { label: "Shared truck to Chintamani", sayAmountRs: 33000, confidence: "high" },
      ],
      poolAvailable: true,
    })

    it("has kind 'advice'", () => {
      expect(template.kind).toBe("advice")
    })

    it("body is non-empty", () => {
      expect(template.body.length).toBeGreaterThan(0)
    })

    it("segment count is ≤ 3 UCS-2 segments", () => {
      const result = validateTemplate(template)
      expect(result.ok).toBe(true)
      expect(result.segments).toBeLessThanOrEqual(3)
    })

    it("body length is ≤ 210 characters", () => {
      expect(template.body.length).toBeLessThanOrEqual(210)
    })
  })

  describe("poolConfirmSmsTemplate", () => {
    const template = poolConfirmSmsTemplate({
      to: "+919999999999",
      crop: "ರಾಗಿ",
      pickupDate: "2026-12-05",
      pickupPlace: "Mulbagal bus stand",
      vehicleNote: "Tata 407",
    })

    it("has kind 'pool_confirm'", () => {
      expect(template.kind).toBe("pool_confirm")
    })

    it("body is non-empty", () => {
      expect(template.body.length).toBeGreaterThan(0)
    })

    it("segment count is ≤ 3 UCS-2 segments", () => {
      const result = validateTemplate(template)
      expect(result.ok).toBe(true)
      expect(result.segments).toBeLessThanOrEqual(3)
    })
  })

  describe("poolConfirmSmsTemplate content", () => {
    it("uses the given Kannada crop name and all details", () => {
      const t = poolConfirmSmsTemplate({
        to: "+919999999999",
        crop: "ರಾಗಿ",
        pickupDate: "2026-12-05",
        pickupPlace: "Mulbagal bus stand",
        vehicleNote: "Tata 407",
      })
      expect(t.body).toBe(
        "ಮಂಡಿ ಸಾಥಿ ಹಂಚಿಕೆ: ರಾಗಿ\nದಿನಾಂಕ: 2026-12-05\nಸ್ಥಳ: Mulbagal bus stand\nವಾಹನ: Tata 407"
      )
    })

    it("labels the warehouse once and has no reply prompt", () => {
      const t = poolConfirmSmsTemplate({
        to: "+919999999999",
        crop: "ರಾಗಿ",
        pickupDate: "2026-12-05",
        pickupPlace: "FPO office",
        warehouseName: "FPO Warehouse",
      })
      expect(t.body.endsWith("ಗೋದಾಮು: FPO Warehouse")).toBe(true)
      expect(t.body).not.toMatch(/Warehouse:/)
      expect(t.body).not.toContain("ಹೌದು/ಇಲ್ಲ")
      expect(validateTemplate(t).ok).toBe(true)
    })
  })

  describe("twilioErrorCode", () => {
    it("keeps only code and status, never the message", () => {
      const err = Object.assign(new Error("The 'To' number +919876543210 is not valid"), {
        code: 21211,
        status: 400,
      })
      const out = twilioErrorCode(err)
      expect(out).toBe("twilio_21211_status_400")
      expect(out).not.toContain("9876")
    })

    it("falls back to a generic code", () => {
      expect(twilioErrorCode(new Error("+919876543210"))).toBe("unknown_sms_error")
      expect(twilioErrorCode(null)).toBe("unknown_sms_error")
    })
  })

  describe("validateTemplate", () => {
    it("accepts templates with ≤ 3 segments", () => {
      expect(validateTemplate({ kind: "advice", to: "", body: "hello", segments: 1 }).ok).toBe(true)
    })

    it("rejects templates with > 3 segments", () => {
      expect(validateTemplate({ kind: "advice", to: "", body: "", segments: 4 }).ok).toBe(false)
    })
  })
})
