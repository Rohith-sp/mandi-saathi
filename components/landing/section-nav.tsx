"use client"

import { useEffect, useRef, useState } from "react"

// Landing page section links. The pill for the section under the sticky
// header is highlighted, both while scrolling and right after a click.

type Item = { id: string; label: string }

const pill =
  "inline-flex shrink-0 whitespace-nowrap min-h-10 items-center rounded-full px-4 text-sm no-underline transition-colors duration-150"

// A section counts as current once its top passes this line (px from the top
// of the viewport); it sits just below the sticky header.
const ACTIVE_LINE_PX = 160

export function SectionNav({ items, label }: { items: Item[]; label: string }) {
  const [active, setActive] = useState<string | null>(null)
  const navRef = useRef<HTMLElement>(null)
  const ids = items.map((i) => i.id).join(",")

  useEffect(() => {
    const sections = ids
      .split(",")
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null)
    if (sections.length === 0) return

    let frame = 0
    const update = () => {
      frame = 0
      let current: string | null = null
      for (const el of sections) {
        if (el.getBoundingClientRect().top - ACTIVE_LINE_PX <= 0) current = el.id
      }
      const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4
      if (atBottom) current = sections[sections.length - 1].id
      setActive(current)
    }
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }
    update()
    window.addEventListener("scroll", onScroll, { passive: true })
    window.addEventListener("resize", onScroll)
    return () => {
      if (frame) cancelAnimationFrame(frame)
      window.removeEventListener("scroll", onScroll)
      window.removeEventListener("resize", onScroll)
    }
  }, [ids])

  // On phones the pills scroll sideways: keep the current one in view.
  useEffect(() => {
    const nav = navRef.current
    if (!nav || !active) return
    const link = nav.querySelector<HTMLElement>(`a[href="#${active}"]`)
    if (!link) return
    const left = link.offsetLeft - nav.offsetLeft
    if (left < nav.scrollLeft || left + link.offsetWidth > nav.scrollLeft + nav.clientWidth) {
      nav.scrollTo({ left: left - 8, behavior: "smooth" })
    }
  }, [active])

  return (
    <nav
      ref={navRef}
      aria-label={label}
      className="order-3 -mx-1 flex w-[calc(100%+0.5rem)] gap-2 overflow-x-auto px-1 [scrollbar-width:none] md:order-none md:mx-0 md:w-auto md:px-0"
    >
      {items.map(({ id, label: text }) => {
        const on = active === id
        return (
          <a
            key={id}
            href={`#${id}`}
            onClick={() => setActive(id)}
            aria-current={on ? "location" : undefined}
            className={`${pill} ${on ? "bg-sky font-medium text-ink hover:bg-sky-strong" : "bg-soft text-ink hover:bg-lime-soft"} hover:text-ink`}
          >
            {text}
          </a>
        )
      })}
    </nav>
  )
}
