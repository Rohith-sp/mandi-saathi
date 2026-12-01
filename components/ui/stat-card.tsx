export function StatCard({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-card border border-line bg-white p-4">
      <p className="text-xs font-medium uppercase tracking-wider text-muted-2">{label}</p>
      <p className="mt-1 font-heading text-2xl font-bold text-ink">{value}</p>
    </div>
  )
}
