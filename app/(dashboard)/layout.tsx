import Link from "next/link"
import { LogOut } from "lucide-react"
import { DashboardNav } from "./nav"
import { redirect } from "next/navigation"
import { getOperatorContext } from "@/lib/data/dashboard"
import { Logo } from "@/components/brand/logo"
import { LangToggle } from "@/components/brand/lang-toggle"
import { fmt } from "@/lib/i18n"
import { getT } from "@/lib/i18n/server"

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const { user, fpoId, readOnly } = await getOperatorContext()
  const { lang, t } = await getT()

  if (!user) {
    redirect("/login")
  }

  return (
    <div className="min-h-screen bg-canvas p-3 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-[1840px] rounded-shell bg-surface p-4 sm:p-6 lg:p-8 xl:px-12">
        <div className="sticky top-0 z-40 -mx-4 border-b border-line/70 bg-surface/95 px-4 pb-3 pt-2 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8 xl:-mx-12 xl:px-12">
        <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
          <Link href="/overview" className="inline-flex min-h-11 items-center">
            <Logo />
          </Link>
          <div className="flex items-center gap-3">
          <LangToggle lang={lang} label={t.lang.label} />
          <form action="/logout" method="post">
            <button
              type="submit"
              className="inline-flex min-h-11 items-center gap-2 rounded-full bg-soft px-4 text-sm font-medium text-ink transition-colors hover:bg-lime-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              {t.common.logout}
            </button>
          </form>
          </div>
        </header>
        <div className="mt-3">
          <DashboardNav
            label={t.nav.dashboard}
            labels={{
              "/overview": t.nav.overview,
              "/requests": t.nav.requests,
              "/pools": t.nav.pools,
              "/prices": t.nav.prices,
              "/map": t.nav.map,
              "/analytics": t.nav.analytics,
              "/loans": t.nav.loans,
            }}
          />
        </div>
        </div>

        <main className="mt-6 min-w-0">
          {readOnly && (
            <p
              role="status"
              className="mb-5 inline-flex flex-wrap items-center gap-2 rounded-full bg-sky px-4 py-2 text-sm text-ink"
            >
              <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold">{t.dashboardLayout.readOnlyBadge}</span>
              {t.dashboardLayout.readOnlyText}
            </p>
          )}
          {fpoId ? (
            children
          ) : (
            <div
              role="alert"
              className="rounded-bento border border-accent/30 bg-accent-tint p-5 text-sm text-accent-ink"
            >
              <p className="font-semibold">{t.dashboardLayout.notLinkedTitle}</p>
              <p className="mt-1">
                {fmt(t.dashboardLayout.notLinkedBody, { account: user.email ?? t.dashboardLayout.thisAccount })}
              </p>
            </div>
          )}
        </main>
      </div>
    </div>
  )
}
