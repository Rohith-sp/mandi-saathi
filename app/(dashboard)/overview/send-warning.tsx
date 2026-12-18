"use client"

import { useId, useState } from "react"
import { Button } from "@/components/ui/button"
import { fmt } from "@/lib/i18n/core"
import type { Dict } from "@/lib/i18n"

export interface WarningRegion {
  district: string
  taluks: string[]
  hasHeavyRain: boolean
}

interface Preview {
  recipients: number
  body: string | null
  alreadySent: boolean
}

const selectClass = "min-h-11 w-full rounded-xl border border-input-line bg-white px-3 text-sm text-ink"

async function readJson(res: Response): Promise<Record<string, unknown> | null> {
  if (!res.headers.get("content-type")?.includes("application/json")) return null
  try {
    return (await res.json()) as Record<string, unknown>
  } catch {
    return null
  }
}

export function SendWarning({
  regions,
  readOnly,
  t,
}: {
  regions: WarningRegion[]
  readOnly: boolean
  t: Dict["weather"]
}) {
  const ids = useId()
  const [district, setDistrict] = useState(regions[0]?.district ?? "")
  const [taluk, setTaluk] = useState("")
  const [preview, setPreview] = useState<Preview | null>(null)
  const [busy, setBusy] = useState<"preview" | "send" | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)

  const region = regions.find((r) => r.district === district)
  const noHeavy = region ? !region.hasHeavyRain : true

  const reset = () => {
    setPreview(null)
    setError(null)
    setDone(null)
  }

  async function call(confirm: boolean) {
    setError(null)
    setDone(null)
    setBusy(confirm ? "send" : "preview")
    try {
      const res = await fetch("/api/weather-alerts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ district, taluk: taluk || undefined, confirm }),
      })
      const json = await readJson(res)
      if (!res.ok) {
        const code = typeof json?.error === "string" ? json.error : ""
        setError((t.errors as Record<string, string>)[code] ?? fmt(t.httpError, { status: res.status }))
        if (code === "already_sent") setPreview(null)
        return
      }
      if (confirm) {
        setPreview(null)
        setDone(fmt(t.sent, { sent: Number(json?.sent ?? 0), failed: Number(json?.failed ?? 0) }))
      } else {
        setPreview({
          recipients: Number(json?.recipients ?? 0),
          body: typeof json?.body === "string" ? json.body : null,
          alreadySent: json?.alreadySent === true,
        })
        if (json?.alreadySent === true) setError(t.errors.already_sent)
      }
    } catch {
      setError(t.network)
    } finally {
      setBusy(null)
    }
  }

  const canSend = preview !== null && preview.body !== null && preview.recipients > 0 && !preview.alreadySent

  return (
    <div className="mt-6 space-y-4 border-t border-line pt-5">
      <h3 className="m-0 font-heading text-base font-semibold text-ink">{t.sendTitle}</h3>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`${ids}-d`} className="mb-1 block text-sm font-medium text-muted">{t.district}</label>
          <select
            id={`${ids}-d`}
            value={district}
            onChange={(e) => {
              setDistrict(e.target.value)
              setTaluk("")
              reset()
            }}
            className={selectClass}
          >
            {regions.map((r) => (
              <option key={r.district} value={r.district}>{r.district}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`${ids}-t`} className="mb-1 block text-sm font-medium text-muted">{t.taluk}</label>
          <select
            id={`${ids}-t`}
            value={taluk}
            onChange={(e) => {
              setTaluk(e.target.value)
              reset()
            }}
            className={selectClass}
          >
            <option value="">{t.wholeDistrict}</option>
            {(region?.taluks ?? []).map((x) => (
              <option key={x} value={x}>{x}</option>
            ))}
          </select>
        </div>
      </div>

      {readOnly ? (
        <p className="m-0 text-sm text-muted-2">{t.readOnly}</p>
      ) : noHeavy ? (
        <p className="m-0 rounded-xl bg-soft p-3 text-sm text-muted">{t.noHeavy}</p>
      ) : (
        <Button type="button" variant="secondary" disabled={busy !== null || !district} onClick={() => call(false)} className="w-full sm:w-auto">
          {busy === "preview" ? t.previewing : t.preview}
        </Button>
      )}

      {preview && preview.body && (
        <div className="space-y-3">
          <p className="m-0 text-sm text-muted">{fmt(t.recipients, { n: preview.recipients })}</p>
          <pre
            aria-label={t.messageLabel}
            className="m-0 whitespace-pre-wrap break-words rounded-xl bg-soft p-3 font-sans text-sm text-ink"
          >
            {preview.body}
          </pre>
          <Button type="button" disabled={!canSend || busy !== null} onClick={() => call(true)} className="w-full sm:w-auto">
            {busy === "send" ? t.sending : fmt(t.send, { n: preview.recipients })}
          </Button>
        </div>
      )}

      {error && <div role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</div>}
      {done && <div className="rounded-xl bg-lime-soft p-3 text-sm text-deep">{done}</div>}
    </div>
  )
}
