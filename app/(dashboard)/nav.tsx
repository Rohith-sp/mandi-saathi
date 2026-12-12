"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { ClipboardList, LayoutDashboard, Layers, LineChart, MapPin } from "lucide-react"

const NAV = [
  { href: "/overview", label: "Overview", Icon: LayoutDashboard },
  { href: "/requests", label: "Requests", Icon: ClipboardList },
  { href: "/pools", label: "Pools", Icon: Layers },
  { href: "/prices", label: "Prices", Icon: LineChart },
  { href: "/map", label: "Map", Icon: MapPin },
] as const

export function DashboardNav() {
  const pathname = usePathname()
  return (
    <nav
      aria-label="Dashboard"
      className="flex gap-1 overflow-x-auto md:flex-col md:overflow-visible"
    >
      {NAV.map(({ href, label, Icon }) => {
        const active = pathname === href || pathname.startsWith(`${href}/`)
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`flex min-h-11 shrink-0 items-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors ${
              active
                ? "bg-ink-active text-on-dark"
                : "text-on-dark-muted hover:bg-ink-2 hover:text-on-dark"
            }`}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
            {label}
          </Link>
        )
      })}
    </nav>
  )
}
