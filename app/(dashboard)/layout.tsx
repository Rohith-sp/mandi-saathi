import Link from "next/link"
import { LogOut } from "lucide-react"
import { DashboardNav } from "./nav"
import { redirect } from "next/navigation"
import { getOperatorContext } from "@/lib/data/dashboard"

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const { user, fpoId, readOnly } = await getOperatorContext()

  if (!user) {
    redirect("/login")
  }

  return (
    <div className="min-h-screen bg-section md:flex">
      <aside className="bg-ink px-3 py-2 text-on-dark md:sticky md:top-0 md:flex md:h-screen md:w-60 md:shrink-0 md:flex-col md:px-4 md:py-6">
        <div className="flex items-center justify-between gap-3 md:mb-8 md:block">
          <Link href="/overview" className="flex min-h-11 items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary font-heading text-sm font-bold">
              MS
            </span>
            <span className="font-heading text-lg font-semibold">Mandi Saathi</span>
          </Link>
          <form action="/logout" method="post" className="md:hidden">
            <button
              type="submit"
              className="flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm text-on-dark-muted hover:bg-ink-2"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Logout
            </button>
          </form>
        </div>
        <DashboardNav />
        <form action="/logout" method="post" className="mt-auto hidden md:block">
          <button
            type="submit"
            className="flex min-h-11 w-full items-center gap-2 rounded-lg border border-line-dark px-3 text-sm text-on-dark-muted hover:bg-ink-2 hover:text-on-dark"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Logout
          </button>
        </form>
      </aside>

      <main className="min-w-0 flex-1 px-4 py-6 sm:px-8">
        {readOnly && (
          <p role="status" className="mb-4 rounded-lg border border-line bg-white px-4 py-2 text-sm text-muted">
            Demo account: sample data, read-only. Confirming pools is turned off.
          </p>
        )}
        {fpoId ? (
          children
        ) : (
          <div
            role="alert"
            className="rounded-lg border border-accent/30 bg-accent-tint p-4 text-sm text-accent-ink"
          >
            <p className="font-semibold">Not linked to an FPO</p>
            <p className="mt-1">
              You are signed in as {user.email ?? "this account"}, but no operator
              record links this account to an FPO. Ask your FPO admin to add you,
              then sign in again.
            </p>
          </div>
        )}
      </main>
    </div>
  )
}
