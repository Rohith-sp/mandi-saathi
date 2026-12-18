import { afterEach, describe, it, expect, vi } from "vitest"
import { adviceSmsTemplate, loanSmsTemplate, poolConfirmSmsTemplate, validateTemplate } from "../lib/sms/templates"
import { gatewayErrorCode, sendSms, toE164India } from "../lib/sms/client"

describe("SMS templates", () => {
  describe("adviceSmsTemplate", () => {
    const template = adviceSmsTemplate({
      to: "+919999999999",
      crop: "ragi",
      quantityQtls: 15,
      options: [
        { id: "sell_local", mandi: "Kolar", sayAmountRs: 28900, confidence: "high" },
        { id: "sell_far_pooled", mandi: "Chintamani", sayAmountRs: 33000, confidence: "high" },
      ],
      poolAvailable: true,
    })

    it("has kind 'advice'", () => {
      expect(template.kind).toBe("advice")
    })

    it("body is non-empty", () => {
      expect(template.body.length).toBeGreaterThan(0)
    })

    it("fits 4 UCS-2 parts", () => {
      const result = validateTemplate(template)
      expect(result.ok).toBe(true)
      expect(template.body.length).toBeLessThanOrEqual(268)
    })
  })

  describe("advice SMS (Kannada only)", () => {
    const demo = {
      to: "+919999999999",
      crop: "tomato",
      quantityQtls: 15,
      options: [
        { id: "sell_far_pooled", mandi: "Bangarpet APMC", sayAmountRs: 20100, confidence: "medium" },
        { id: "sell_far_alone", mandi: "Bangarpet APMC", sayAmountRs: 18900, confidence: "medium" },
        { id: "sell_local", mandi: "Srinivasapur APMC", sayAmountRs: 13200, confidence: "medium" },
      ],
      poolAvailable: true,
    }

    it("Kannada SMS has no English words except the rupee digits and keeps all three options", () => {
      const t = adviceSmsTemplate(demo)
      expect(t.body).toBe(
        "ಮಂಡಿ ಸಾಥಿ: ಟೊಮೇಟೊ 15 ಕ್ವಿಂಟಾಲ್\n" +
          "1. ಬಂಗಾರಪೇಟೆಗೆ ಹಂಚಿಕೆ ಲಾರಿ ₹20,100 (ಸ್ವಲ್ಪ ಖಚಿತ)\n" +
          "2. ಬಂಗಾರಪೇಟೆ ಮಂಡಿ, ನೀವೊಬ್ಬರೇ ₹18,900 (ಸ್ವಲ್ಪ ಖಚಿತ)\n" +
          "3. ಶ್ರೀನಿವಾಸಪುರ ಮಂಡಿಯಲ್ಲಿ ₹13,200 (ಸ್ವಲ್ಪ ಖಚಿತ)\n" +
          "ಹಂಚಿಕೆ ಲಾರಿಗೆ ರೈತ ಸಂಘ ಕರೆ ಮಾಡುತ್ತೆ.\n" +
          "ನಿರ್ಧಾರ ನಿಮ್ಮದು.",
      )
      expect(t.body).not.toMatch(/[A-Za-z]/)
      expect(validateTemplate(t).ok).toBe(true)
    })

    it("drops lowest options first and never cuts the closing", () => {
      const t = adviceSmsTemplate({
        ...demo,
        options: [{ id: "sell_local", mandi: "x".repeat(300), sayAmountRs: 1000, confidence: "low" }],
      })
      expect(t.body.length).toBeLessThanOrEqual(268)
      expect(t.body.endsWith("ನಿರ್ಧಾರ ನಿಮ್ಮದು.")).toBe(true)
    })
  })

  describe("loanSmsTemplate", () => {
    const base = {
      to: "+919999999999",
      crop: "ragi",
      quantityQtls: 15,
      warehouse: "KSWC Bangarpet",
      loanRs: 22500,
      interestRs: 131,
      storageChargeRs: 150,
      storageChargeConfirmed: true,
      loanEligibleAlone: false,
      poolQtyForLoan: 67,
    }

    it("is Kannada only, kind loan, fits 4 parts and ends with the closing", () => {
      const t = loanSmsTemplate(base)
      expect(t.kind).toBe("loan")
      expect(t.body).toContain("ಗೋದಾಮು: KSWC Bangarpet")
      expect(t.body).toContain("₹22,500")
      expect(t.body).toContain("₹131")
      expect(t.body).toContain("₹150")
      expect(t.body).toContain("ಸುಮಾರು 67 ಕ್ವಿಂಟಾಲ್ ಒಟ್ಟಾಗಿ ಇಡಬೇಕು; ರೈತ ಸಂಘ ಸಹಾಯ ಮಾಡುತ್ತೆ.")
      expect(t.body.endsWith("ನಿರ್ಧಾರ ನಿಮ್ಮದು.")).toBe(true)
      expect(t.body.replace("KSWC Bangarpet", "")).not.toMatch(/[A-Za-z]/)
      expect(validateTemplate(t).ok).toBe(true)
    })

    it("unconfirmed fee: says so and labels the amount an estimate, still fits", () => {
      const t = loanSmsTemplate({ ...base, storageChargeConfirmed: false, storageChargeRs: 378 })
      expect(t.body).toContain("ಗೋದಾಮು ಶುಲ್ಕ ಖಚಿತವಿಲ್ಲ; ಅಂದಾಜು (1 ತಿಂಗಳು) ₹378")
      expect(t.body).not.toContain("ಗೋದಾಮು ಶುಲ್ಕ (")
      const long = loanSmsTemplate({
        ...base,
        storageChargeConfirmed: false,
        warehouse: "CWC Bangalore-I, Yeshwanthpur",
        loanRs: 1234567,
        interestRs: 7201,
        storageChargeRs: 8000,
      })
      expect(validateTemplate(long).ok).toBe(true)
    })

    it("omits the pooling line when the lot alone reaches the loan minimum", () => {
      const t = loanSmsTemplate({ ...base, quantityQtls: 80, loanEligibleAlone: true })
      expect(t.body).not.toContain("ಒಟ್ಟಾಗಿ")
      expect(validateTemplate(t).ok).toBe(true)
    })

    it("fits 4 parts with the longest seeded warehouse name and large amounts", () => {
      const t = loanSmsTemplate({
        ...base,
        warehouse: "CWC Bangalore-I, Yeshwanthpur",
        loanRs: 1234567,
        interestRs: 7201,
        storageChargeRs: 8000,
      })
      expect(validateTemplate(t).ok).toBe(true)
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

  describe("toE164India", () => {
    it.each([
      ["9876543210", "+919876543210"],
      ["09876543210", "+919876543210"],
      ["919876543210", "+919876543210"],
      ["+91 98765 43210", "+919876543210"],
      ["12345", ""],
      ["5876543210", ""],
      ["", ""],
    ])("%s -> %s", (input, expected) => {
      expect(toE164India(input)).toBe(expected)
    })
  })

  describe("gatewayErrorCode", () => {
    it("classifies timeouts and network errors without the message", () => {
      const timeout = Object.assign(new Error("timed out +919876543210"), { name: "TimeoutError" })
      expect(gatewayErrorCode(timeout)).toBe("gateway_timeout")
      expect(gatewayErrorCode(new TypeError("fetch failed"))).toBe("gateway_network_error")
      expect(gatewayErrorCode(new Error("+919876543210"))).toBe("unknown_sms_error")
      expect(gatewayErrorCode(null)).toBe("unknown_sms_error")
    })
  })

  describe("sendSms via SMS Gate", () => {
    function fakeSupabase() {
      const insert = vi.fn().mockResolvedValue({ error: null })
      return { insert, client: { from: () => ({ insert }) } as never }
    }

    afterEach(() => {
      vi.unstubAllEnvs()
      vi.unstubAllGlobals()
    })

    it("posts the documented request with Basic auth and logs queued", async () => {
      vi.stubEnv("SMS_GATEWAY_URL", "https://gw.example/3rdparty/v1/")
      vi.stubEnv("SMS_GATEWAY_USER", "user1")
      vi.stubEnv("SMS_GATEWAY_PASSWORD", "pass1")
      const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: "msg-1" }), { status: 202 }))
      vi.stubGlobal("fetch", fetchMock)
      const { insert, client } = fakeSupabase()

      const out = await sendSms({ to: "9876543210", body: "ನಮಸ್ಕಾರ", kind: "advice", farmerId: "f1", supabase: client })

      expect(out).toEqual({ queued: true, providerId: "msg-1" })
      const [url, init] = fetchMock.mock.calls[0]
      expect(url).toBe("https://gw.example/3rdparty/v1/messages")
      expect(init.method).toBe("POST")
      expect(init.headers.Authorization).toBe(`Basic ${Buffer.from("user1:pass1").toString("base64")}`)
      expect(JSON.parse(init.body)).toEqual({ textMessage: { text: "ನಮಸ್ಕಾರ" }, phoneNumbers: ["+919876543210"], withDeliveryReport: true })
      expect(insert).toHaveBeenCalledWith({ farmer_id: "f1", kind: "advice", provider_id: "msg-1", status: "queued" })
    })

    it("logs a failed row on a non-2xx response and never throws", async () => {
      vi.stubEnv("SMS_GATEWAY_USER", "user1")
      vi.stubEnv("SMS_GATEWAY_PASSWORD", "pass1")
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("nope", { status: 401 })))
      const { insert, client } = fakeSupabase()

      const out = await sendSms({ to: "+919876543210", body: "x", kind: "pool_confirm", supabase: client })

      expect(out).toEqual({ queued: false, error: "sms_send_failed" })
      expect(insert).toHaveBeenCalledWith(expect.objectContaining({ status: "failed", error: "gateway_status_401" }))
    })

    it("logs a timeout without throwing", async () => {
      vi.stubEnv("SMS_GATEWAY_USER", "user1")
      vi.stubEnv("SMS_GATEWAY_PASSWORD", "pass1")
      vi.stubGlobal("fetch", vi.fn().mockRejectedValue(Object.assign(new Error("t"), { name: "TimeoutError" })))
      const { insert, client } = fakeSupabase()

      const out = await sendSms({ to: "9876543210", body: "x", kind: "advice", supabase: client })

      expect(out.queued).toBe(false)
      expect(insert).toHaveBeenCalledWith(expect.objectContaining({ error: "gateway_timeout" }))
    })

    it("returns sms_not_configured without calling the gateway when credentials are missing", async () => {
      vi.stubEnv("SMS_GATEWAY_USER", "")
      vi.stubEnv("SMS_GATEWAY_PASSWORD", "")
      const fetchMock = vi.fn()
      vi.stubGlobal("fetch", fetchMock)
      const { insert, client } = fakeSupabase()

      const out = await sendSms({ to: "9876543210", body: "x", kind: "advice", supabase: client })

      expect(out).toEqual({ queued: false, error: "sms_not_configured" })
      expect(fetchMock).not.toHaveBeenCalled()
      expect(insert).toHaveBeenCalledWith(expect.objectContaining({ error: "sms_not_configured" }))
    })

    it("treats an invalid number as not configured", async () => {
      vi.stubEnv("SMS_GATEWAY_USER", "user1")
      vi.stubEnv("SMS_GATEWAY_PASSWORD", "pass1")
      vi.stubEnv("TEST_PHONE", "")
      const fetchMock = vi.fn()
      vi.stubGlobal("fetch", fetchMock)
      const { client } = fakeSupabase()

      const out = await sendSms({ to: "12345", body: "x", kind: "advice", supabase: client })

      expect(out.error).toBe("sms_not_configured")
      expect(fetchMock).not.toHaveBeenCalled()
    })
  })

  describe("validateTemplate", () => {
    it("accepts templates with ≤ 3 segments", () => {
      expect(validateTemplate({ kind: "advice", to: "", body: "hello", segments: 1 }).ok).toBe(true)
    })

    it("rejects advice over 4 parts and pool_confirm over 3", () => {
      expect(validateTemplate({ kind: "advice", to: "", body: "", segments: 4 }).ok).toBe(true)
      expect(validateTemplate({ kind: "advice", to: "", body: "", segments: 5 }).ok).toBe(false)
      expect(validateTemplate({ kind: "pool_confirm", to: "", body: "", segments: 4 }).ok).toBe(false)
    })
  })
})
