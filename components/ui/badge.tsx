import { cn } from "@/lib/utils"

const TONES = {
  open: "bg-primary-tint text-primary",
  pooled: "bg-accent-tint text-accent-ink",
  neutral: "bg-section text-muted",
  danger: "bg-red-50 text-red-800",
} as const

export function Badge({
  tone = "neutral",
  className,
  children,
}: {
  tone?: keyof typeof TONES
  className?: string
  children: React.ReactNode
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium",
        TONES[tone],
        className
      )}
    >
      {children}
    </span>
  )
}
