import { MascotMark } from "./mascot"

// Brand mark: the "Saathi" mascot face (components/brand/mascot.tsx), plus the wordmark.
export function LogoMark({ size = 32, className = "" }: { size?: number; className?: string }) {
  return <MascotMark size={size} className={className} />
}

export function Logo({ size = 32, dark = false }: { size?: number; dark?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark size={size} />
      <span className={`font-heading text-xl font-bold ${dark ? "text-on-dark" : "text-ink"}`}>Mandi Saathi</span>
    </span>
  )
}
