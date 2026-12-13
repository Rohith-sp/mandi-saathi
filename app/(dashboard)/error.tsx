"use client"

import { useEffect, useState } from "react"
import { LANG_COOKIE, getDict, parseLang, type Lang } from "@/lib/i18n"

export default function DashboardError({
  error,
  retry,
}: {
  error: unknown
  retry: () => void
}) {
  // Error boundaries cannot read server cookies; read the language client-side.
  const [lang, setLang] = useState<Lang>("en")
  useEffect(() => {
    const m = document.cookie.match(new RegExp(`(?:^|; )${LANG_COOKIE}=([^;]*)`))
    setLang(parseLang(m?.[1]))
  }, [])
  const t = getDict(lang).error

  useEffect(() => {
    // Message only: never log row data (phones, debts) from the client.
    console.error(error instanceof Error ? error.message : "dashboard_error")
  }, [error])

  return (
    <div role="alert" className="rounded-bento border border-red-200 bg-red-50 p-5 text-sm text-red-800">
      <p className="font-semibold">{t.title}</p>
      <p className="mt-1">{t.body}</p>
      <button
        type="button"
        onClick={() => retry()}
        className="mt-3 min-h-11 rounded-full bg-deep px-5 py-2 text-white hover:bg-ink"
      >
        {t.retry}
      </button>
    </div>
  )
}
