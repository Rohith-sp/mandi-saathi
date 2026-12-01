import Link from "next/link"
import { redirect } from "next/navigation"
import { getOperatorContext } from "@/lib/data/dashboard"

const NAV = [
  { href: "/requests", label: "Requests" },
  { href: "/pools", label: "Pools" },
  { href: "/map", label: "Map" },
  { href: "/prices", label: "Prices" },
] as const

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const { user, fpoId } = await getOperatorContext()

  if (!user) {
    redirect("/login")
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <nav className="bg-slate-900 text-white px-3 py-2 sm:px-4 sm:py-3">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <Link href="/requests" className="flex items-center gap-2 shrink-0">
            <span className="text-yellow-500 font-bold text-lg">MS</span>
            <span className="font-semibold text-lg tracking-tight">Mandi Saathi</span>
          </Link>
          <div className="flex items-center gap-1 overflow-x-auto max-w-full -mx-1 px-1">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="shrink-0 px-2 py-2 sm:px-3 text-sm font-medium rounded hover:bg-slate-800 transition"
              >
                {item.label}
              </Link>
            ))}
            <form action="/logout" method="post" className="shrink-0">
              <button
                type="submit"
                className="px-2 py-2 sm:px-3 text-sm font-medium text-red-200 rounded hover:bg-red-500/10 hover:text-red-400 transition"
              >
                Logout
              </button>
            </form>
          </div>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto px-3 sm:px-6 py-6">
        {fpoId ? (
          children
        ) : (
          <div
            role="alert"
            className="rounded-lg border border-yellow-300 bg-yellow-50 p-4 text-sm text-yellow-900"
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
