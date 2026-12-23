import { describe, it, expect } from "vitest"
import { safeNextPath, DEFAULT_AFTER_LOGIN } from "../app/auth/safe-next"
import { parseRequestFilters, requestsHref } from "../app/(dashboard)/requests/filters"
import { config as proxyConfig } from "../proxy"

describe("safeNextPath", () => {
  it("keeps same-origin paths", () => {
    expect(safeNextPath("/pools/abc?x=1")).toBe("/pools/abc?x=1")
  })
  it.each([null, undefined, "", "https://evil.com", "//evil.com", "/\\evil.com", "evil", "/\t/evil.com"])(
    "falls back for %j",
    (v) => {
      expect(safeNextPath(v)).toBe(DEFAULT_AFTER_LOGIN)
    }
  )
})

describe("parseRequestFilters", () => {
  it("defaults to page 1 and no filters", () => {
    expect(parseRequestFilters({})).toEqual({
      crop: undefined,
      status: undefined,
      week: undefined,
      page: 1,
    })
  })
  it("accepts valid values and coerces page", () => {
    expect(
      parseRequestFilters({ crop: " ragi ", status: "pooled", week: "2026-11-30", page: "3" })
    ).toEqual({ crop: "ragi", status: "pooled", week: "2026-11-30", page: 3 })
  })
  it("drops each invalid field without discarding the others", () => {
    expect(
      parseRequestFilters({ crop: "ragi'; drop", status: "all", week: "next week", page: "-2" })
    ).toEqual({ crop: undefined, status: undefined, week: undefined, page: 1 })
    expect(parseRequestFilters({ crop: "tur", page: "99999" })).toMatchObject({ crop: "tur", page: 1 })
  })
  it("takes the first of repeated params", () => {
    expect(parseRequestFilters({ status: ["open", "closed"] }).status).toBe("open")
  })
  it("drops impossible calendar dates before querying Postgres", () => {
    for (const week of ["2026-99-99", "2026-02-30", "2025-02-29"]) {
      expect(parseRequestFilters({ week }).week).toBeUndefined()
    }
  })
  it("uses the Monday of the chosen sale week", () => {
    expect(parseRequestFilters({ week: "2026-12-23" }).week).toBe("2026-12-21")
    expect(parseRequestFilters({ week: "2027-01-03" }).week).toBe("2026-12-28")
  })
})

describe("requestsHref", () => {
  it("keeps filters and omits page 1", () => {
    const f = parseRequestFilters({ crop: "ragi", status: "open" })
    expect(requestsHref(f, 1)).toBe("/requests?crop=ragi&status=open")
    expect(requestsHref(f, 2)).toBe("/requests?crop=ragi&status=open&page=2")
    expect(requestsHref(parseRequestFilters({}), 1)).toBe("/requests")
  })
})

describe("proxy matcher", () => {
  const re = new RegExp(`^${proxyConfig.matcher[0]}$`)
  it("skips secret-authed API routes and static files", () => {
    for (const p of ["/api/advise", "/api/bolna/call-complete", "/api/cron/pools", "/api/health", "/_next/static/x.js", "/logo.png"]) {
      expect(re.test(p), p).toBe(false)
    }
  })
  it("runs on dashboard pages and the session-authed pool API", () => {
    for (const p of ["/requests", "/pools/abc", "/auth/callback", "/api/pools/abc/confirm", "/api/advisex"]) {
      expect(re.test(p), p).toBe(true)
    }
  })
})
