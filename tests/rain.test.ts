import { describe, it, expect } from "vitest"
import { rainNote } from "../lib/calc/rain"

describe("rain_note (CALC_SPEC section 11)", () => {
  it("is null without an outlook or without a heavy-rain day", () => {
    expect(rainNote(null)).toBeNull()
    expect(rainNote({ district: "Kolar", heavyRainDates: [], totalMm: 40 })).toBeNull()
  })

  it("names one heavy-rain day", () => {
    const n = rainNote({ district: "Kolar", heavyRainDates: ["2026-10-03"], totalMm: 80.4 })
    expect(n?.say).toBe("Heavy rain, 64.5 mm or more in a day, is forecast in Kolar district on 3 Oct.")
    expect(n?.totalMm).toBe(80.4)
  })

  it("lists several days with a final 'and'", () => {
    const n = rainNote({ district: "Chikkaballapur", heavyRainDates: ["2026-10-03", "2026-10-04", "2026-10-06"], totalMm: 230 })
    expect(n?.say).toBe("Heavy rain, 64.5 mm or more in a day, is forecast in Chikkaballapur district on 3 Oct, 4 Oct and 6 Oct.")
  })
})
