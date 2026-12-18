import { describe, expect, it } from "vitest"
import {
  bolnaSecretFromRequest,
  checkBolnaSecret,
  checkCronSecret,
  cronSecretFromRequest,
} from "../lib/auth"

describe.each([
  ["checkBolnaSecret", checkBolnaSecret],
  ["checkCronSecret", checkCronSecret],
])("%s", (_name, check) => {
  it("accepts the right secret", () => expect(check("s3cret", "s3cret")).toBe(true))
  it("rejects a wrong secret", () => expect(check("s3creT", "s3cret")).toBe(false))
  it("rejects a different-length secret", () => expect(check("s3cret-long", "s3cret")).toBe(false))
  it("rejects a missing header", () => expect(check(null, "s3cret")).toBe(false))
  it("rejects when no secret is configured", () => expect(check("x", undefined)).toBe(false))
})

describe("secret extraction", () => {
  it("reads the Bearer token", () => {
    const req = new Request("http://x/", { headers: { authorization: "Bearer abc" } })
    expect(cronSecretFromRequest(req)).toBe("abc")
    expect(cronSecretFromRequest(new Request("http://x/"))).toBeNull()
  })
  it("accepts ?token= only when allowed", () => {
    const req = new Request("http://x/?token=t1")
    expect(bolnaSecretFromRequest(req)).toBeNull()
    expect(bolnaSecretFromRequest(req, { allowQueryToken: true })).toBe("t1")
  })
})
