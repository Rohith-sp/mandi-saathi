export function PageSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading">
      <div className="h-10 w-56 animate-pulse rounded-full bg-soft" />
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-28 animate-pulse rounded-bento bg-soft" />
        ))}
      </div>
      <div className="h-64 animate-pulse rounded-bento bg-soft" />
    </div>
  )
}
