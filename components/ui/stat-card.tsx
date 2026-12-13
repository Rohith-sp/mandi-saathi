const TONES = {
  deep: { box: "bg-deep text-white", label: "text-white", value: "text-lime" },
  lime: { box: "bg-lime text-ink", label: "text-ink", value: "text-ink" },
  soft: { box: "bg-soft text-ink", label: "text-muted", value: "text-ink" },
  sky: { box: "bg-sky text-ink", label: "text-ink", value: "text-ink" },
} as const

export function StatCard({
  label,
  value,
  tone = "soft",
}: {
  label: string
  value: string | number
  tone?: keyof typeof TONES
}) {
  const t = TONES[tone]
  return (
    <div className={`rounded-bento p-6 ${t.box}`}>
      <p className={`text-sm font-medium ${t.label}`}>{label}</p>
      <p className={`mt-3 font-heading text-5xl font-bold ${t.value}`}>{value}</p>
    </div>
  )
}
