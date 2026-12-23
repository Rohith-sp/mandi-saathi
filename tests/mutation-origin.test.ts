import { describe, expect, it, vi } from "vitest"
import { NextRequest } from "next/server"
import { POST as confirmPool } from "@/app/api/pools/[id]/confirm/route"
import { PATCH as editLoan } from "@/app/api/loans/[id]/route"
import { POST as collectLoan } from "@/app/api/loans/[id]/collect/route"
import { POST as weatherAlert } from "@/app/api/weather-alerts/route"
import { POST as logout } from "@/app/logout/route"
import { isSameOriginMutation } from "@/lib/http/same-origin"

const { createServerClient, createServiceClient } = vi.hoisted(() => ({
  createServerClient: vi.fn(),
  createServiceClient: vi.fn(),
}))
vi.mock("@/lib/supabase/server", () => ({ createServerClient, createServiceClient }))
vi.mock("@/lib/pooling/calls", () => ({ startConfirmationCalls: vi.fn() }))

const id = "11111111-1111-4111-8111-111111111111"
const params = { params: Promise.resolve({ id }) }
const rejectedHeaders: Record<string, string>[] = [
  { origin: "https://other.example" },
  { origin: "null" },
  { "sec-fetch-site": "cross-site" },
]
const routes = [
  { path: `/api/pools/${id}/confirm`, method: "POST", body: { pickup_date: "2026-12-25", pickup_place: "Gate" }, run: (r: NextRequest) => confirmPool(r, params) },
  { path: `/api/loans/${id}`, method: "PATCH", body: { status: "new" }, run: (r: NextRequest) => editLoan(r, params) },
  { path: `/api/loans/${id}/collect`, method: "POST", body: {}, run: (r: NextRequest) => collectLoan(r, params) },
  { path: "/api/weather-alerts", method: "POST", body: { district: "Kolar" }, run: weatherAlert },
  { path: "/logout", method: "POST", body: {}, run: logout },
]

describe("cookie-authenticated mutation origin checks", () => {
  it("accepts same-origin browser writes and headerless authenticated API clients", () => {
    expect(isSameOriginMutation(new Request("https://app.example/api", {
      headers: { origin: "https://app.example", "sec-fetch-site": "same-origin" },
    }))).toBe(true)
    expect(isSameOriginMutation(new Request("http://localhost:3000/api"))).toBe(true)
  })

  it.each(["https://app.example.evil", "https://app.example/path", "invalid", "https://user@app.example"])(
    "rejects malformed or misleading origins: %s", (origin) => {
      expect(isSameOriginMutation(new Request("https://app.example/api", { headers: { origin } }))).toBe(false)
    },
  )
  for (const route of routes) {
    for (const headers of rejectedHeaders) {
      it(`rejects ${route.method} ${route.path} from ${JSON.stringify(headers)} before auth or side effects`, async () => {
        vi.clearAllMocks()
        createServerClient.mockResolvedValue({
          auth: {
            getUser: async () => ({ data: { user: null }, error: null }),
            signOut: async () => ({ error: null }),
          },
        })
        const response = await route.run(new NextRequest(`https://app.example${route.path}`, {
          method: route.method,
          headers: { ...headers, "content-type": "application/json" },
          body: JSON.stringify(route.body),
        }))
        expect(response.status).toBe(403)
        expect(await response.json()).toEqual({ error: "invalid_origin" })
        expect(createServerClient).not.toHaveBeenCalled()
        expect(createServiceClient).not.toHaveBeenCalled()
      })
    }
  }
})
