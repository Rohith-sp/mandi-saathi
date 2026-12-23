"use client"

import { useEffect, useRef, type ReactNode } from "react"

/**
 * Adapted from ReactBits AnimatedContent/FadeContent (see docs/motion-sources.md).
 * Unlike the upstream invisible wrapper, server content remains readable when
 * JavaScript, animation imports, or observers fail. Landing-only, not global.
 */
export function LandingSequence({ children, className }: { children: ReactNode; className?: string }) {
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let disposed = false
    let revert: (() => void) | undefined
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return

    void Promise.all([import("gsap"), import("gsap/ScrollTrigger")]).then(([{ gsap }, { ScrollTrigger }]) => {
      if (disposed || !root.current) return
      gsap.registerPlugin(ScrollTrigger)
      const media = gsap.matchMedia()
      media.add("(prefers-reduced-motion: no-preference)", () => {
        const context = gsap.context(() => {
          gsap.utils.toArray<HTMLElement>("[data-reveal]").forEach((element) => {
            gsap.fromTo(element, { y: 16, opacity: 0.86 }, {
              y: 0, opacity: 1, duration: 0.5, ease: "power3.out",
              immediateRender: false,
              clearProps: "transform,opacity",
              scrollTrigger: { trigger: element, start: "top 92%", once: true },
            })
          })
        }, root)
        return () => context.revert()
      })
      revert = () => media.revert()
    }).catch(() => {
      // Enhancement unavailable: content stays in its visible server state.
    })
    return () => { disposed = true; revert?.() }
  }, [])
  return <div ref={root} className={className}>{children}</div>
}
