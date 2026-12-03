import { describe, it, expect } from "vitest"
import { resolveVillage } from "../lib/data/advise"

type Row = { id: string; name: string; district: string; fpo_id: string | null; lat: number | null; lng: number | null; score: number; source_id?: string }

function fakeSupabase(rows: Row[]) {
  const calls: unknown[] = []
  const client = {
    rpc: async (fn: string, args: unknown) => {
      calls.push({ fn, args })
      return { data: rows, error: null }
    },
  }
  return { client: client as unknown as Parameters<typeof resolveVillage>[0]["supabase"], calls }
}

const row = (over: Partial<Row>): Row => ({
  id: "v1", name: "Mulbagal", district: "Kolar", fpo_id: null, lat: 13.165, lng: 78.392, score: 1, ...over,
})

describe("resolveVillage", () => {
  it("returns the single exact match with its coordinates", async () => {
    const { client, calls } = fakeSupabase([row({}), row({ id: "v2", name: "Mulbagilu", score: 0.7, lat: 13.3, lng: 78.2 })])
    const v = await resolveVillage({ supabase: client, villageName: "mulbagal", district: "Kolar" })
    expect(v).toMatchObject({ id: "v1", location: { lat: 13.165, lng: 78.392 } })
    expect(calls[0]).toMatchObject({ fn: "village_candidates", args: { p_name: "mulbagal", p_district: "Kolar" } })
  })

  it("returns null when the same name exists in several places", async () => {
    const { client } = fakeSupabase([row({}), row({ id: "v2", district: "Tumakuru", lat: 13.34, lng: 77.1 })])
    expect(await resolveVillage({ supabase: client, villageName: "Mulbagal" })).toBeNull()
  })

  it("accepts a clear fuzzy winner when the district is known", async () => {
    const { client } = fakeSupabase([row({ score: 0.8 }), row({ id: "v2", name: "Malur", score: 0.5, lat: 13.3, lng: 78.2 })])
    expect((await resolveVillage({ supabase: client, villageName: "Mulbagall", district: "Kolar" }))?.id).toBe("v1")
  })

  it("never accepts a fuzzy-only match without a district", async () => {
    // Real case: "Mulbagilu" scores higher against Mulabagilu (Shivamogga) than Mulbagal (Kolar).
    const { client } = fakeSupabase([
      row({ id: "far", name: "Mulabagilu", district: "Shivamogga", score: 0.62, lat: 13.7, lng: 75.2 }),
      row({ score: 0.46 }),
    ])
    expect(await resolveVillage({ supabase: client, villageName: "Mulbagilu" })).toBeNull()
  })

  it("Kannada spelling variants match by consonant skeleton within a district", async () => {
    const { client } = fakeSupabase([
      row({ id: "far", name: "Muthur", score: 0.5, lat: 13.0, lng: 78.0 }),
      row({ score: 0.46 }),
    ])
    expect((await resolveVillage({ supabase: client, villageName: "Mulbagilu", district: "Kolar" }))?.id).toBe("v1")
  })

  it("one town drawn as several rows within 5 km counts once, HQ point preferred", async () => {
    const { client } = fakeSupabase([
      row({ id: "poly1", lat: 13.17, lng: 78.38, source_id: "soi:1" }),
      row({ id: "hq", lat: 13.165, lng: 78.392, source_id: "hq:taluk_hq:kolar:mulbagal" }),
      row({ id: "poly2", lat: 13.15, lng: 78.42, source_id: "soi:2" }),
    ])
    expect((await resolveVillage({ supabase: client, villageName: "Mulbagal" }))?.id).toBe("hq")
  })

  it("rejects close fuzzy matches and weak ones", async () => {
    const close = fakeSupabase([row({ score: 0.75 }), row({ id: "v2", name: "Mulbagal Betta", score: 0.7, lat: 13.3, lng: 78.2 })])
    expect(await resolveVillage({ supabase: close.client, villageName: "x", district: "Kolar" })).toBeNull()
    const weak = fakeSupabase([row({ score: 0.5 })])
    expect(await resolveVillage({ supabase: weak.client, villageName: "x", district: "Kolar" })).toBeNull()
  })

  it("keeps location null when the row has no point", async () => {
    const { client } = fakeSupabase([row({ lat: null, lng: null })])
    expect((await resolveVillage({ supabase: client, villageName: "Mulbagal" }))?.location).toBeNull()
  })
})

describe("resolveVillage same-place collapse", () => {
  it("treats alternate spellings at one point as one village", async () => {
    const { client } = fakeSupabase([
      row({ name: "Kondihalli", score: 0.85 }),
      row({ id: "v1alt", name: "Kondehalli", score: 0.8 }),
    ])
    expect((await resolveVillage({ supabase: client, villageName: "Kondihali", district: "Kolar" }))?.id).toBe("v1")
  })
})
