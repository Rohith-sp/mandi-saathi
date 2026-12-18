import { NextResponse } from "next/server"
import { checkCronSecret, cronSecretFromRequest } from "@/lib/auth"
import { createServiceClient } from "@/lib/supabase/server"
import { refreshSmsStatuses } from "@/lib/sms/status"

export const runtime = "nodejs"

export async function POST(req: Request) {
  if (!checkCronSecret(cronSecretFromRequest(req), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 })
  }
  const result = await refreshSmsStatuses({ supabase: createServiceClient() })
  return NextResponse.json(result)
}
