import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"
import RequestsPage from "@/app/(dashboard)/requests/page"
import { en } from "@/lib/i18n/en"

vi.mock("@/lib/i18n/server", () => ({ getT: async () => ({ lang: "en", t: en }) }))
vi.mock("@/lib/data/dashboard", () => ({
  getOperatorFpoId: async () => "test-fpo",
  listRequests: async () => ({ rows: [], page: 1, hasMore: false }),
}))
vi.mock("@/lib/data/crops", () => ({
  listCropOptions: async () => [{ id: "ragi", name_en: "Ragi", name_kn: "ರಾಗಿ" }],
}))

describe("request filter recovery", () => {
  it("offers crop names rather than requiring internal IDs", async () => {
    const html = renderToStaticMarkup(await RequestsPage({ searchParams: Promise.resolve({}) }))
    expect(html).toContain('<option value="ragi">')
    expect(html).toContain("Ragi")
    expect(html).not.toContain("Crop id (e.g.")
  })
  it("distinguishes filtered emptiness and links to clear filters", async () => {
    const html = renderToStaticMarkup(await RequestsPage({ searchParams: Promise.resolve({ crop: "ragi" }) }))
    expect(html).toContain("No requests match these filters.")
    expect(html).toContain("Clear filters")
    expect(html).not.toContain("Requests appear here after farmers call in.")
  })
})
