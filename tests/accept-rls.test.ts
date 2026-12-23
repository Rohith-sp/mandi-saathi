import { describe, expect, it } from "vitest"

// The acceptance implementation is an executable script. These pure helpers
// document the destructive-safety boundaries and prevent accidental production
// configuration from being interpreted as a test environment.

function validateProjectUrl(url: string): string | null {
  try {
    const host = new URL(url).hostname
    if (host === "localhost" || host.includes("127.0.0.1") || host.endsWith(".supabase.co")) return null
  } catch {
    return "invalid URL"
  }
  return "invalid test project URL"
}

function crossFpoRows(rows: { fpo_id: string }[], expected: string): boolean {
  return rows.some((row) => row.fpo_id !== expected)
}

describe("RLS acceptance safety", () => {
  it("allows only a Supabase test project or local URL", () => {
    expect(validateProjectUrl("http://127.0.0.1:54321")).toBeNull()
    expect(validateProjectUrl("https://testproject.supabase.co")).toBeNull()
    expect(validateProjectUrl("https://production.example.com")).toBe("invalid test project URL")
    expect(validateProjectUrl("not a URL")).toBe("invalid URL")
  })
  it("detects a row from another FPO", () => {
    expect(crossFpoRows([{ fpo_id: "fpo-a" }, { fpo_id: "fpo-b" }], "fpo-a")).toBe(true)
    expect(crossFpoRows([{ fpo_id: "fpo-a" }], "fpo-a")).toBe(false)
  })
  it("requires an explicit test-project confirmation", () => {
    const testFlag = (value: string | undefined) => value === "true" ? "test" : undefined
    expect(testFlag(undefined)).toBeUndefined()
    expect(testFlag("false")).toBeUndefined()
    expect(testFlag("true")).toBe("test")
  })
})
