import { cn } from "@/lib/utils"

const TONES = {
  open: "bg-primary-tint text-primary",
  pooled: "bg-accent-tint text-accent-ink",
  neutral: "bg-soft text-muted",
  success: "bg-primary-tint text-primary",
  warning: "bg-accent-tint text-accent-ink",
  info: "bg-sky text-ink",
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
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold",
        TONES[tone],
        className
      )}
    >
      {children}
    </span>
  )
}
