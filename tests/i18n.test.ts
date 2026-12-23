import { describe, it, expect } from "vitest"
import { en } from "@/lib/i18n/en"
import { kn } from "@/lib/i18n/kn"
import { fmt, parseLang } from "@/lib/i18n"

function flatten(v: unknown, prefix = ""): Record<string, unknown> {
  if (typeof v === "string") return { [prefix]: v }
  const out: Record<string, unknown> = {}
  for (const [k, child] of Object.entries(v as object)) {
    Object.assign(out, flatten(child, prefix ? `${prefix}.${k}` : k))
  }
  return out
}

describe("i18n dictionaries", () => {
  const e = flatten(en)
  const k = flatten(kn)

  it("every en key exists in kn and is non-empty, and vice versa", () => {
    expect(Object.keys(k).sort()).toEqual(Object.keys(e).sort())
    for (const key of Object.keys(e)) {
      expect((e[key] as string).trim(), `en.${key}`).not.toBe("")
      expect((k[key] as string).trim(), `kn.${key}`).not.toBe("")
    }
  })

  it("kn keeps the same placeholders and bold markers as en", () => {
    const marks = (s: string) => [(s.match(/\{\w+\}/g) ?? []).sort().join(), (s.match(/\*\*/g) ?? []).length]
    for (const key of Object.keys(e)) {
      expect(marks(k[key] as string), key).toEqual(marks(e[key] as string))
    }
  })

  it("fmt and parseLang", () => {
    expect(fmt("{n} pools", { n: 3 })).toBe("3 pools")
    expect(parseLang("kn")).toBe("kn")
    expect(parseLang("fr")).toBe("en")
    expect(parseLang(undefined)).toBe("en")
  })
  it("keeps forecast percentiles explicit rather than promising minimum/maximum prices", () => {
    for (const t of [en, kn]) {
      for (const percentile of ["P10", "P50", "P90"]) {
        expect(t.prices.thForecast).toContain(percentile)
      }
    }
    expect(kn.prices.thForecast).not.toContain("ಗರಿಷ್ಠ")
    expect(kn.prices.thForecast).not.toContain("ಕನಿಷ್ಠ")
  })
})
