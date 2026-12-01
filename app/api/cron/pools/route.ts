import { NextResponse } from "next/server"
import { checkCronSecret, cronSecretFromRequest } from "@/lib/auth"
import { createServiceClient } from "@/lib/supabase/server"
import { CALC_CONFIG } from "@/lib/calc/config"
import { groupPools } from "@/lib/pooling/group"
import { persistPools } from "@/lib/pooling/persist"
import {
  rpcPoolingCandidates,
  rpcPoolingMandiPrices,
  rpcPoolingWarehouses,
} from "@/lib/pooling/db"

export const runtime = "nodejs"

export async function POST(req: Request) {
  if (!checkCronSecret(cronSecretFromRequest(req), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 })
  }

  const supabase = createServiceClient()

  // Open, poolable requests not in any non-cancelled pool, ordered
  // (quantity desc, id asc) by the SQL function.
  const { data: requests, error: reqError } = await rpcPoolingCandidates(supabase)
  if (reqError || !requests) {
    return NextResponse.json({ error: "db_query_failed" }, { status: 500 })
  }
  if (requests.length === 0) {
    return NextResponse.json({ created: 0, skipped: 0, unassigned: 0 })
  }

  // Bounded: latest non-stale price per (mandi, crop) for the crops present.
  const cropIds = [...new Set(requests.map((r) => r.cropId))].sort()
  const [pricesRes, warehousesRes] = await Promise.all([
    rpcPoolingMandiPrices(supabase, cropIds, CALC_CONFIG.PRICE_STALE_DAYS),
    rpcPoolingWarehouses(supabase),
  ])
  if (pricesRes.error || !pricesRes.data || warehousesRes.error || !warehousesRes.data) {
    return NextResponse.json({ error: "db_query_failed" }, { status: 500 })
  }

  const { pools, unassigned } = groupPools({
    requests,
    mandiPrices: pricesRes.data,
    warehouses: warehousesRes.data,
  })

  const result = await persistPools({ supabase, pools })
  if (result.failed > 0) {
    return NextResponse.json({ error: "db_write_failed" }, { status: 500 })
  }

  return NextResponse.json({
    created: result.created,
    skipped: result.skipped,
    unassigned: unassigned.length,
  })
}
