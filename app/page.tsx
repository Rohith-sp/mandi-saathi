import { redirect } from "next/navigation"
import { getAuthUser } from "@/lib/supabase/server"
import { Landing } from "@/components/landing/landing"

// Signed-in operators go straight to their requests queue; everyone else
// sees the public landing page.
export default async function Home() {
  const user = await getAuthUser()
  if (user) redirect("/requests")
  return <Landing />
}
