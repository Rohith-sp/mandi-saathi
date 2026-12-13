// Brand mark: a lime leaf in a deep-green disc, plus the wordmark.
// Placeholder until the mascot (docs/TASKS.md T4.8) is drawn.
export function LogoMark({ size = 32, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 34 34" aria-hidden="true" className={`shrink-0 ${className}`}>
      <circle cx="17" cy="17" r="17" fill="#14532D" />
      <path d="M10 21c0-6 4-10 12-11-1 7-5 12-12 11z" fill="#D9F26B" />
      <path d="M10 24c3-4 6-7 10-10" stroke="#14532D" strokeWidth="1.6" fill="none" />
    </svg>
  )
}

export function Logo({ size = 32, dark = false }: { size?: number; dark?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark size={size} />
      <span className={`font-heading text-xl font-bold ${dark ? "text-on-dark" : "text-ink"}`}>Mandi Saathi</span>
    </span>
  )
}
