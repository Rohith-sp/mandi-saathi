import { redirect } from "next/navigation"
import { getAuthUser } from "@/lib/supabase/server"

// The operator dashboard is the entry point. Send signed-in operators to
// their requests queue and everyone else to the magic-link login.
export default async function Home() {
  const user = await getAuthUser()
  redirect(user ? "/requests" : "/login")
}
