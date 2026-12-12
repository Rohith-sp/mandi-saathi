/**
 * Create (or reset) a password login for an FPO operator and link it to an FPO.
 * No email is sent: the account is confirmed directly with the service role.
 *
 *   npm run operator -- <email> [fpo_id]
 *     Real operator. Prints a new random password once. fpo_id defaults to the
 *     only FPO in the DB other than the demo FPO.
 *
 *   npm run operator -- --demo
 *     Public read-only demo login, shown on /login. Uses the credentials in
 *     lib/demo-login.ts, links to "Demo FPO (sample data)"
 *     (run `npm run seed:demo` first) and sets read_only. Re-run it to reset the
 *     password if someone changes it.
 */
import { randomBytes } from "node:crypto"
import { createClient } from "@supabase/supabase-js"
import { DEMO_LOGIN } from "../lib/demo-login"

const DEMO_FPO_NAME = "Demo FPO (sample data)" // same as scripts/seed-demo.ts

const args = process.argv.slice(2)
const demo = args.includes("--demo")
const [emailArg, fpoArg] = args.filter((a) => a !== "--demo")
const email = demo ? DEMO_LOGIN.email : emailArg
if (!email || !email.includes("@")) {
  console.error("usage: npm run operator -- <email> [fpo_id] | --demo")
  process.exit(1)
}

async function main() {
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  })

  let fpoId = fpoArg
  if (demo) {
    const { data, error } = await db.from("fpos").select("id").eq("name", DEMO_FPO_NAME).limit(2)
    if (error) throw new Error(error.message)
    if (data.length !== 1) throw new Error(`expected one FPO named "${DEMO_FPO_NAME}"; run npm run seed:demo first`)
    fpoId = data[0].id
  } else if (!fpoId) {
    const { data, error } = await db.from("fpos").select("id").neq("name", DEMO_FPO_NAME).limit(2)
    if (error) throw new Error(error.message)
    if (data.length !== 1) throw new Error("pass fpo_id: expected exactly one real FPO in the DB")
    fpoId = data[0].id
  }

  const password = demo ? DEMO_LOGIN.password : "ms-" + randomBytes(6).toString("hex")
  const { data: list, error: listError } = await db.auth.admin.listUsers({ perPage: 1000 })
  if (listError) throw new Error(listError.message)
  let user = list.users.find((u) => u.email?.toLowerCase() === email!.toLowerCase())
  if (user) {
    const { error } = await db.auth.admin.updateUserById(user.id, { password, email_confirm: true })
    if (error) throw new Error(error.message)
  } else {
    const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true })
    if (error) throw new Error(error.message)
    user = data.user!
  }

  const { error: opError } = await db
    .from("operators")
    .upsert(
      { user_id: user.id, fpo_id: fpoId, name: demo ? "Demo (read-only)" : email.split("@")[0], read_only: demo },
      { onConflict: "user_id" }
    )
  if (opError) throw new Error(opError.message)

  console.log(
    demo
      ? `Demo operator ready (read-only): ${email}\nPassword: ${password} (public, shown on /login)`
      : `Operator ready: ${email}\nPassword: ${password}\nSign in at /login with the Password option.`
  )
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err)
  process.exit(1)
})
