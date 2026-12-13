"use client"

import { useEffect, useRef, useState } from "react"

// "Saathi", the Mandi Saathi mascot: a round sprout with a call headset.
// Original artwork for this project (13 Dec 2026). Decorative by default.
// Same artwork as app/icon.svg (favicon); keep the two in step.
//
// variant "full": floats, blinks, leaves sway, eyes follow the pointer, hops when tapped.
// variant "mark": for the logo (16–40 px). Cropped, no shadow; blinks and sways only,
// leaves wiggle when the parent `.group` is hovered.
// All motion lives in app/globals.css under prefers-reduced-motion: no-preference.
export function Mascot({
  size = 160,
  className = "",
  title,
  variant = "full",
}: {
  size?: number
  className?: string
  title?: string
  variant?: "full" | "mark"
}) {
  const ref = useRef<SVGSVGElement>(null)
  const [hop, setHop] = useState(false)
  const full = variant === "full"

  // Eyes follow the pointer. Writes CSS variables directly; no re-render per move.
  useEffect(() => {
    const svg = ref.current
    if (!full || !svg) return
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    let frame = 0
    const onMove = (e: PointerEvent) => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const r = svg.getBoundingClientRect()
        const dx = e.clientX - (r.left + r.width / 2)
        const dy = e.clientY - (r.top + r.height * 0.55)
        const d = Math.hypot(dx, dy) || 1
        const k = Math.min(1, d / 240) * 4 // max 4 user units
        svg.style.setProperty("--ms-ex", `${((dx / d) * k).toFixed(2)}px`)
        svg.style.setProperty("--ms-ey", `${((dy / d) * k * 0.8).toFixed(2)}px`)
      })
    }
    window.addEventListener("pointermove", onMove, { passive: true })
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener("pointermove", onMove)
    }
  }, [full])

  return (
    <svg
      ref={ref}
      width={size}
      height={size}
      viewBox={full ? "0 0 200 200" : "14 9 172 172"}
      className={`ms ms-${variant} shrink-0 overflow-visible ${hop ? "ms-hop" : ""} ${className}`}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      onPointerDown={full ? () => setHop(true) : undefined}
      onAnimationEnd={(e) => {
        if (e.animationName === "ms-hop") setHop(false)
      }}
    >
      {full && <ellipse className="ms-shadow" cx="100" cy="186" rx="52" ry="8" fill="#0F1F17" opacity="0.12" />}
      <g className="ms-body">
        {/* sprout leaves */}
        <g className="ms-leaves">
          <path d="M100 52c-4-22 8-38 34-40 0 24-14 38-34 40z" fill="#D9F26B" stroke="#14532D" strokeWidth="4" strokeLinejoin="round" />
          <path d="M100 52c2-18-8-30-28-32-1 19 10 30 28 32z" fill="#B8D94A" stroke="#14532D" strokeWidth="4" strokeLinejoin="round" />
          <path d="M100 58V40" stroke="#14532D" strokeWidth="4" strokeLinecap="round" />
        </g>
        {/* body */}
        <path d="M100 52c42 0 68 30 68 70 0 36-28 58-68 58s-68-22-68-58c0-40 26-70 68-70z" fill="#166534" stroke="#14532D" strokeWidth="4" />
        {/* belly */}
        <path d="M64 140c8 18 22 26 36 26s28-8 36-26c-10 6-22 9-36 9s-26-3-36-9z" fill="#1F7A44" />
        {/* cheeks */}
        <circle cx="66" cy="126" r="9" fill="#F59E8B" opacity="0.55" />
        <circle cx="134" cy="126" r="9" fill="#F59E8B" opacity="0.55" />
        {/* eyes */}
        <g className="ms-eyes">
          <ellipse cx="80" cy="108" rx="11" ry="13" fill="#FFFFFF" />
          <ellipse cx="120" cy="108" rx="11" ry="13" fill="#FFFFFF" />
          <g className="ms-pupils">
            <circle cx="82" cy="111" r="6" fill="#0F1F17" />
            <circle cx="122" cy="111" r="6" fill="#0F1F17" />
            <circle cx="84" cy="108" r="2" fill="#FFFFFF" />
            <circle cx="124" cy="108" r="2" fill="#FFFFFF" />
          </g>
        </g>
        {/* smile */}
        <path d="M86 130c8 9 20 9 28 0" fill="none" stroke="#0F1F17" strokeWidth="4" strokeLinecap="round" />
        {/* headset */}
        <path d="M40 112c0-38 26-62 60-62s60 24 60 62" fill="none" stroke="#8FA8F2" strokeWidth="7" strokeLinecap="round" />
        <rect x="28" y="104" width="18" height="30" rx="8" fill="#8FA8F2" stroke="#0F1F17" strokeWidth="4" />
        <rect x="154" y="104" width="18" height="30" rx="8" fill="#8FA8F2" stroke="#0F1F17" strokeWidth="4" />
        <path d="M40 132c4 16 18 22 34 20" fill="none" stroke="#8FA8F2" strokeWidth="4.5" strokeLinecap="round" />
        <circle className="ms-mic" cx="78" cy="152" r="6" fill="#D9F26B" stroke="#0F1F17" strokeWidth="3" />
      </g>
    </svg>
  )
}
