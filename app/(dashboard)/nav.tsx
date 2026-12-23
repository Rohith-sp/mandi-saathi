"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { motion, useReducedMotion } from "motion/react"
import { BarChart3, ClipboardList, LayoutDashboard, Layers, Landmark, LineChart, MapPin } from "lucide-react"

const NAV = [
  { href: "/overview", Icon: LayoutDashboard },
  { href: "/requests", Icon: ClipboardList },
  { href: "/pools", Icon: Layers },
  { href: "/prices", Icon: LineChart },
  { href: "/map", Icon: MapPin },
  { href: "/analytics", Icon: BarChart3 },
  { href: "/loans", Icon: Landmark },
] as const

export function DashboardNav({ label, labels }: { label: string; labels: Record<string, string> }) {
  const pathname = usePathname()
  const reducedMotion = useReducedMotion()
  return (
    <nav
      aria-label={label}
      className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-2 [scrollbar-width:thin] md:flex-wrap md:overflow-visible md:pb-0"
    >
      {NAV.map(({ href, Icon }) => {
        const active = pathname === href || pathname.startsWith(`${href}/`)
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`relative isolate flex min-h-11 shrink-0 items-center gap-2 rounded-xl px-4 text-sm font-medium transition-colors ${
              active
                ? "bg-deep text-white"
                : "bg-soft text-ink hover:bg-lime-soft"
            }`}
          >
            {active && <motion.span
              aria-hidden="true"
              layoutId="dashboard-active"
              initial={false}
              transition={{ duration: reducedMotion ? 0 : 0.16 }}
              className="absolute inset-0 -z-10 rounded-xl bg-deep"
            />}
            <Icon className="h-4 w-4" aria-hidden="true" />
            {labels[href]}
          </Link>
        )
      })}
    </nav>
  )
}
