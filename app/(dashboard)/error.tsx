"use client"

import { useEffect } from "react"

export default function DashboardError({
  error,
  retry,
}: {
  error: unknown
  retry: () => void
}) {
  useEffect(() => {
    // Message only: never log row data (phones, debts) from the client.
    console.error(error instanceof Error ? error.message : "dashboard_error")
  }, [error])

  return (
    <div role="alert" className="rounded-bento border border-red-200 bg-red-50 p-5 text-sm text-red-800">
      <p className="font-semibold">Could not load this page.</p>
      <p className="mt-1">Check your connection and try again.</p>
      <button
        type="button"
        onClick={() => retry()}
        className="mt-3 min-h-11 rounded-full bg-deep px-5 py-2 text-white hover:bg-ink"
      >
        Try again
      </button>
    </div>
  )
}
