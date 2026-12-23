import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { LandingSequence } from "@/components/motion/landing-sequence"

describe("progressive enhancement for landing motion", () => {
  it("server-renders all content without an invisible initial state", () => {
    const html = renderToStaticMarkup(createElement(LandingSequence, {
      children: createElement("h1", { "data-reveal": true }, "Farmer selling options"),
    }))
    expect(html).toContain("Farmer selling options")
    expect(html).not.toContain("invisible")
    expect(html).not.toMatch(/opacity:\s*0(?:;|")/)
    expect(html).not.toContain("aria-hidden")
  })
})
