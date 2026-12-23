import { createClient } from "@supabase/supabase-js"
import { z } from "zod"

/**
 * Read-only Supabase RLS acceptance for a dedicated test project.
 *
 * This script NEVER creates accounts, writes data, disables RLS or revokes
 * sessions. The caller supplies real test-project email/password credentials
 * for two operators. It verifies that one operator cannot read another FPO.
 *
 * Run:
 *   RLS_ACCEPT_PROJECT_URL=https://TEST_REF.supabase.co \
 *   RLS_ACCEPT_ANON_KEY=... \
 *   RLS_ACCEPT_FPO_A_EMAIL=... RLS_ACCEPT_FPO_A_PASSWORD=... \
 *   RLS_ACCEPT_FPO_B_EMAIL=... RLS_ACCEPT_FPO_B_PASSWORD=... \
 *   npm run accept:rls
 */

const configSchema = z.object({
  url: z.string().url(),
  projectName: z.enum(["test"]).optional(),
  anonKey: z.string().min(20),
  aEmail: z.string().email(),
  aPassword: z.string().min(8),
  bEmail: z.string().email(),
  bPassword: z.string().min(8),
})

function productionGuard(url: string): void {
  const host = new URL(url).hostname
  if (host !== "localhost" && !host.includes("127.0.0.1") && !host.endsWith(".supabase.co")) {
    throw new Error("RLS_ACCEPT_PROJECT_URL must be a Supabase project or explicit local URL")
  }
}

async function login(url: string, key: string, email: string, password: string) {
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data, error } = await db.auth.signInWithPassword({ email, password })
  if (error || !data.user) throw new Error(`test login failed for ${email}: ${error?.message ?? "no user"}`)
  return db
}

async function main() {
  const config = configSchema.parse({
    url: process.env.RLS_ACCEPT_PROJECT_URL,
    projectName: process.env.RLS_ACCEPT_TEST_PROJECT === "true" ? "test" : undefined,
    anonKey: process.env.RLS_ACCEPT_ANON_KEY,
    aEmail: process.env.RLS_ACCEPT_FPO_A_EMAIL,
    aPassword: process.env.RLS_ACCEPT_FPO_A_PASSWORD,
    bEmail: process.env.RLS_ACCEPT_FPO_B_EMAIL,
    bPassword: process.env.RLS_ACCEPT_FPO_B_PASSWORD,
  })
  if (!config.projectName) {
    throw new Error("set RLS_ACCEPT_TEST_PROJECT=true only for a dedicated test project")
  }
  productionGuard(config.url)

  const a = await login(config.url, config.anonKey, config.aEmail, config.aPassword)
  const b = await login(config.url, config.anonKey, config.bEmail, config.bPassword)

  const [{ data: aRows, error: aError }, { data: bRows, error: bError }] = await Promise.all([
    a.from("sale_requests").select("id, fpo_id").limit(100),
    b.from("sale_requests").select("id, fpo_id").limit(100),
  ])
  if (aError) throw new Error(`FPO A read failed: ${aError.message}`)
  if (bError) throw new Error(`FPO B read failed: ${bError.message}`)

  const [aFpo, bFpo] = await Promise.all([
    a.from("operators").select("fpo_id").maybeSingle(),
    b.from("operators").select("fpo_id").maybeSingle(),
  ])
  if (aFpo.error) throw new Error(`FPO A operator lookup failed: ${aFpo.error.message}`)
  if (bFpo.error) throw new Error(`FPO B operator lookup failed: ${bFpo.error.message}`)
  const fpoA = aFpo.data?.fpo_id as string | undefined
  const fpoB = bFpo.data?.fpo_id as string | undefined
  if (!fpoA || !fpoB) throw new Error("both test users must have an operators row")
  if (fpoA === fpoB) throw new Error("FPO A and FPO B must belong to different FPOs")

  const aCross = (aRows ?? []).some((row) => row.fpo_id !== fpoA)
  const bCross = (bRows ?? []).some((row) => row.fpo_id !== fpoB)
  if (aCross || bCross) throw new Error("cross-FPO row returned; RLS isolation failed")

  console.log(`RLS read isolation passed: FPO A=${fpoA}, FPO B=${fpoB}`)
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "RLS acceptance failed")
  process.exit(1)
})
