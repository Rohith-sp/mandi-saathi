import { after, NextResponse } from "next/server"
import { bolnaSecretFromRequest, checkBolnaSecret } from "@/lib/auth"
import { callBackMissedCaller, callerFromRequest } from "@/lib/missed-call"

export const runtime = "nodejs"

// Telephony providers send a GET or POST when a call is missed. They often cannot set
// headers, so the secret may also arrive as ?token=. It is a separate secret from the
// Bolna tool secret because it sits in a third party's webhook URL.
async function handle(req: Request) {
  const secret = bolnaSecretFromRequest(req, { allowQueryToken: true })
  if (!checkBolnaSecret(secret, process.env.MISSED_CALL_SECRET)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 })
  }

  const phone = await callerFromRequest(req)
  if (!phone) return NextResponse.json({ error: "invalid_caller" }, { status: 400 })

  // Answer now so the provider's webhook never times out; place the call afterwards.
  // Also wake /api/advise so the farmer's advice is not a cold start; a failed warm-up is ignored.
  const warm = new URL("/api/advise", req.url)
  after(() => Promise.all([callBackMissedCaller(phone), fetch(warm, { cache: "no-store" }).catch(() => undefined)]))
  return NextResponse.json({ ok: true })
}

export const POST = handle
export const GET = handle
