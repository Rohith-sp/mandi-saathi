import { describe, expect, it, vi } from "vitest"
import { executeOnce } from "@/lib/http/side-effect"

describe("execute side effects once", () => {
  it("returns success and does not retry", async () => {
    const effect = vi.fn(async () => "call-id")
    expect(await executeOnce(effect, 100)).toEqual({ ok: true, data: "call-id" })
    expect(effect).toHaveBeenCalledTimes(1)
  })
  it("returns timeout once and never repeats a side effect", async () => {
    const effect = vi.fn((_signal: AbortSignal) => new Promise<string>((_resolve, reject) => {
      setTimeout(() => reject(new Error("still pending")), 1000)
    }))
    expect(await executeOnce(effect, 5)).toEqual({ ok: false, kind: "timeout" })
    expect(effect).toHaveBeenCalledTimes(1)
  })
  it("returns ordinary failure once", async () => {
    const effect = vi.fn(async () => { throw new Error("provider rejected") })
    expect(await executeOnce(effect, 100)).toEqual({ ok: false, kind: "error" })
    expect(effect).toHaveBeenCalledTimes(1)
  })
})
