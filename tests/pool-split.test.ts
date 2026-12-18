import { describe, expect, it } from "vitest"
import { splitPoolTruckCost } from "@/lib/calc/pool-split"
import { truckCost } from "@/lib/calc/options"

const mandi = { lat: 13.0, lng: 77.5 }
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)

describe("splitPoolTruckCost", () => {
  it("empty pool", () => {
    expect(splitPoolTruckCost([], mandi).totalRs).toBe(0)
  })

  it("single member pays whole main trip, no pickup", () => {
    const r = splitPoolTruckCost([{ id: "a", quantityQtl: 20, lat: 13.3, lng: 77.5 }], mandi)
    expect(r.shares[0].pickupRs).toBe(0)
    expect(r.shares[0].totalRs).toBe(r.totalRs)
    expect(Math.abs(r.totalRs - truckCost(r.mainKm))).toBeLessThanOrEqual(3)
  })

  it("equal villages: zero pickup, split by quintals", () => {
    const m = (id: string, q: number) => ({ id, quantityQtl: q, lat: 13.2, lng: 77.5 })
    const r = splitPoolTruckCost([m("a", 10), m("b", 30)], mandi)
    expect(r.shares.every((s) => s.pickupRs === 0)).toBe(true)
    const a = r.shares.find((s) => s.id === "a")!
    const b = r.shares.find((s) => s.id === "b")!
    expect(b.totalRs).toBeGreaterThan(a.totalRs * 2.9)
    expect(sum(r.shares.map((s) => s.totalRs))).toBe(r.totalRs)
  })

  it("shares sum exactly to total with awkward rounding", () => {
    const ms = [
      { id: "a", quantityQtl: 7, lat: 13.41, lng: 77.62 },
      { id: "b", quantityQtl: 11, lat: 13.33, lng: 77.58 },
      { id: "c", quantityQtl: 13, lat: 13.19, lng: 77.51 },
    ]
    const r = splitPoolTruckCost(ms, mandi)
    expect(sum(r.shares.map((s) => s.totalRs))).toBe(r.totalRs)
    expect(sum(r.shares.map((s) => s.mainShareRs + s.pickupRs))).toBe(r.totalRs)
  })

  it("farthest picked first (pays 0); farther detour pays more pickup", () => {
    const ms = [
      { id: "far", quantityQtl: 10, lat: 13.5, lng: 77.5 },
      { id: "mid", quantityQtl: 10, lat: 13.3, lng: 77.5 },
      { id: "off", quantityQtl: 10, lat: 13.3, lng: 77.9 },
    ]
    const r = splitPoolTruckCost(ms, mandi)
    expect(r.shares[0].id).toBe("far")
    expect(r.shares[0].pickupRs).toBe(0)
    const mid = r.shares.find((s) => s.id === "mid")!
    const off = r.shares.find((s) => s.id === "off")!
    expect(off.pickupKm).toBeGreaterThan(mid.pickupKm)
    expect(off.totalRs).toBeGreaterThan(mid.totalRs)
  })

  it("over capacity multiplies the main trip by trucks", () => {
    const r = splitPoolTruckCost([{ id: "a", quantityQtl: 120, lat: 13.3, lng: 77.5 }], mandi)
    expect(r.trucks).toBe(3)
  })
})
