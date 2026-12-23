import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"
import { LoginForm } from "@/app/login/login-form"
import { en } from "@/lib/i18n/en"
import { kn } from "@/lib/i18n/kn"

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}))
vi.mock("@/lib/supabase/browser", () => ({
  createBrowserClient: () => ({ auth: {} }),
}))

describe("operator-only login", () => {
  for (const [lang, t] of [["en", en], ["kn", kn]] as const) {
    it(`renders operator authentication without public credentials (${lang})`, () => {
      const html = renderToStaticMarkup(createElement(LoginForm, { lang, t }))
      expect(html).toContain('type="email"')
      expect(html.toLowerCase()).toContain('autocomplete="email"')
      expect(html).toContain('aria-pressed="true"')
      expect(html).not.toContain("demo@example.com")
      expect(html).not.toContain("saathi-demo")
      expect(html).not.toContain("demoTitle")
      expect(html).not.toContain(lang === "en" ? "Fill in the demo login" : "ಡೆಮೊ ಲಾಗಿನ್ ತುಂಬಿರಿ")
    })
  }
})
