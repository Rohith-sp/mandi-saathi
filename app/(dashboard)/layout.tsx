import Link from "next/link"
import { LogOut } from "lucide-react"
import { DashboardNav } from "./nav"
import { redirect } from "next/navigation"
import { getOperatorContext } from "@/lib/data/dashboard"
import { Logo } from "@/components/brand/logo"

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
    <div className="min-h-screen bg-canvas p-3 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-6xl rounded-shell bg-surface p-4 sm:p-6 lg:p-8">
        <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
          <Link href="/overview" className="inline-flex min-h-11 items-center">
            <Logo />
          </Link>
          <form action="/logout" method="post">
            <button
              type="submit"
              className="inline-flex min-h-11 items-center gap-2 rounded-full bg-soft px-4 text-sm font-medium text-ink transition-colors hover:bg-lime-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Logout
            </button>
          </form>
        </header>
        <div className="mt-4">
          <DashboardNav />
        </div>

        <main className="mt-6 min-w-0">
          {readOnly && (
            <p
              role="status"
              className="mb-5 inline-flex flex-wrap items-center gap-2 rounded-full bg-sky px-4 py-2 text-sm text-ink"
            >
              <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold">Read-only</span>
              Demo account: sample data, read-only. Confirming pools is turned off.
            </p>
          )}
          {fpoId ? (
            children
          ) : (
            <div
              role="alert"
              className="rounded-bento border border-accent/30 bg-accent-tint p-5 text-sm text-accent-ink"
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
    </div>
  )
}
