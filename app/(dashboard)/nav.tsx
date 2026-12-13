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
      className="flex flex-wrap gap-2"
    >
      {NAV.map(({ href, label, Icon }) => {
        const active = pathname === href || pathname.startsWith(`${href}/`)
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`flex min-h-11 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-medium transition-colors ${
              active
                ? "bg-deep text-white"
                : "bg-soft text-ink hover:bg-lime-soft"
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
