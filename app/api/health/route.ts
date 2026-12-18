import { NextResponse } from "next/server"
import { CROPS } from "@/lib/calc/config"
import { cropFreshness } from "@/lib/analytics/freshness"
import { kolkataDate } from "@/lib/calc/time"
import { createServiceClient } from "@/lib/supabase/server"

export const runtime = "nodejs"

export async function GET() {
  try {
    const supabase = createServiceClient()
    const today = kolkataDate(new Date())
    const activeCrops = Object.keys(CROPS).filter((id) => CROPS[id].active)

    // One newest-row query per active crop (index on crop_id, price_date); a global max would hide a stale crop.
    const results = await Promise.all(
      activeCrops.map((id) =>
        supabase
          .from("prices")
          .select("price_date")
          .eq("crop_id", id)
          .order("price_date", { ascending: false })
          .limit(1)
          .maybeSingle()
      )
    )
    if (results.some((r) => r.error)) {
      return NextResponse.json({ ok: false, latest_price_date: null }, { status: 503 })
    }

    const crops: Record<string, ReturnType<typeof cropFreshness>> = {}
    activeCrops.forEach((id, i) => {
      crops[id] = cropFreshness(results[i].data?.price_date ?? null, today)
    })
    const newest = Object.values(crops)
      .map((c) => c.latest_price_date)
      .filter((d): d is string => !!d)
      .sort()
      .at(-1)

    return NextResponse.json({ ok: true, latest_price_date: newest ?? null, crops })
  } catch {
    return NextResponse.json({ ok: false, latest_price_date: null }, { status: 503 })
  }
}
