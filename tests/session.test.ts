import { beforeEach, describe, expect, it, vi } from "vitest"
import { NextRequest } from "next/server"
import type { SetAllCookies } from "@supabase/ssr"
import { proxy } from "@/proxy"

const { createServerClient } = vi.hoisted(() => ({ createServerClient: vi.fn() }))
vi.mock("@supabase/ssr", () => ({ createServerClient }))

describe("session refresh response", () => {
  beforeEach(() => vi.resetAllMocks())

  it("retains refreshed cookies and private cache headers across cookie writes", async () => {
    createServerClient.mockImplementation((_url, _key, options: { cookies: { setAll: SetAllCookies } }) => ({
      auth: {
        getUser: async () => {
          await options.cookies.setAll(
            [{ name: "session", value: "refreshed", options: { path: "/", httpOnly: true } }],
            {
              "Cache-Control": "private, no-store",
              Expires: "0",
              Pragma: "no-cache",
            },
          )
          // SSR passes cache headers on the first write only.
          await options.cookies.setAll(
            [{ name: "verifier", value: "", options: { path: "/", maxAge: 0 } }],
            {},
          )
          return { data: { user: null }, error: null }
        },
      },
    }))
    const request = new NextRequest("https://app.example/requests")
    const response = await proxy(request)
    expect(request.cookies.get("session")?.value).toBe("refreshed")
    expect(response.cookies.get("session")?.value).toBe("refreshed")
    expect(response.cookies.get("verifier")?.value).toBe("")
    expect(response.headers.get("cache-control")).toBe("private, no-store")
    expect(response.headers.get("expires")).toBe("0")
    expect(response.headers.get("pragma")).toBe("no-cache")
  })
})
