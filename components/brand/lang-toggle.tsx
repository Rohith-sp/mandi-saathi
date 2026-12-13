"use client"

import { useRouter } from "next/navigation"
import { LANG_COOKIE, LANG_COOKIE_MAX_AGE, type Lang } from "@/lib/i18n/core"

// Pill segmented control. Sets the ms_lang cookie, then re-renders server
// components so every page picks up the new language.
export function LangToggle({ lang, label }: { lang: Lang; label: string }) {
  const router = useRouter()

  const choose = (next: Lang) => {
    if (next === lang) return
    document.cookie = `${LANG_COOKIE}=${next}; path=/; max-age=${LANG_COOKIE_MAX_AGE}; samesite=lax`
    router.refresh()
  }

  const seg = (active: boolean) =>
    `inline-flex min-h-10 items-center justify-center rounded-full px-3.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-deep ${
      active ? "bg-deep text-white" : "text-ink hover:bg-lime-soft"
    }`

  return (
    <div role="group" aria-label={label} className="inline-flex shrink-0 rounded-full bg-soft p-1">
      <button type="button" lang="en" aria-pressed={lang === "en"} onClick={() => choose("en")} className={seg(lang === "en")}>
        EN
      </button>
      <button type="button" lang="kn" aria-pressed={lang === "kn"} onClick={() => choose("kn")} className={`${seg(lang === "kn")} font-kn`}>
        ಕನ್ನಡ
      </button>
    </div>
  )
}
