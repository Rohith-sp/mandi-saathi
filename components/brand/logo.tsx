import { Mascot } from "./mascot"

// Brand mark: the "Saathi" mascot (components/brand/mascot.tsx), plus the wordmark.
// Put `group` on the link or button around it so hovering wiggles the leaves.
export function LogoMark({ size = 36, className = "" }: { size?: number; className?: string }) {
  return <Mascot variant="mark" size={size} className={className} />
}

export function Logo({ size = 36, dark = false }: { size?: number; dark?: boolean }) {
  return (
    <span className="group inline-flex items-center gap-2.5">
      <LogoMark size={size} />
      <span className={`font-heading text-xl font-bold ${dark ? "text-on-dark" : "text-ink"}`}>Mandi Saathi</span>
    </span>
  )
}
