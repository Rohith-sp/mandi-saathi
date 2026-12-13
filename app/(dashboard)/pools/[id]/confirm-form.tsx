"use client"

import { useId, useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { fmt } from "@/lib/i18n/core"
import type { Dict } from "@/lib/i18n"

// Readable text for the error codes POST /api/pools/[id]/confirm returns: t.errors.

async function readJson(res: Response): Promise<Record<string, unknown> | null> {
  if (!res.headers.get("content-type")?.includes("application/json")) return null
  try {
    return (await res.json()) as Record<string, unknown>
  } catch {
    return null
  }
}

export function ConfirmPoolForm({ poolId, t }: { poolId: string; t: Dict["confirm"] }) {
  const router = useRouter()
  const ids = useId()
  const dateId = `${ids}-date`
  const placeId = `${ids}-place`
  const vehicleId = `${ids}-vehicle`
  const [pickupDate, setPickupDate] = useState("")
  const [pickupPlace, setPickupPlace] = useState("")
  const [vehicleNote, setVehicleNote] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [resultMsg, setResultMsg] = useState<string | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setResultMsg(null)
    setSubmitting(true)

    try {
      const res = await fetch(`/api/pools/${poolId}/confirm`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pickup_date: pickupDate,
          pickup_place: pickupPlace,
          vehicle_note: vehicleNote || undefined,
        }),
      })
      const json = await readJson(res)
      if (!res.ok) {
        const code = typeof json?.error === "string" ? json.error : ""
        setError((t.errors as Record<string, string>)[code] ?? fmt(t.httpError, { status: res.status }))
        if (code === "pool_not_proposed") router.refresh()
      } else {
        const calls = typeof json?.calls_started === "number" ? json.calls_started : 0
        setResultMsg(fmt(t.started, { n: calls }))
        router.refresh()
      }
    } catch {
      setError(t.network)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 max-w-md">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label htmlFor={dateId} className="block text-sm font-medium text-muted mb-1">
            {t.pickupDate}
          </label>
          <Input
            id={dateId}
            type="date"
            required
            value={pickupDate}
            onChange={(e) => setPickupDate(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor={placeId} className="block text-sm font-medium text-muted mb-1">
            {t.pickupPlace}
          </label>
          <Input
            id={placeId}
            required
            value={pickupPlace}
            onChange={(e) => setPickupPlace(e.target.value)}
            placeholder={t.placePlaceholder}
          />
        </div>
      </div>
      <div>
        <label htmlFor={vehicleId} className="block text-sm font-medium text-muted mb-1">
          {t.vehicleNote}
        </label>
        <Input
          id={vehicleId}
          value={vehicleNote}
          onChange={(e) => setVehicleNote(e.target.value)}
          placeholder={t.vehiclePlaceholder}
        />
      </div>
      {error && (
        <div role="alert" className="text-sm text-red-700 bg-red-50 p-3 rounded-xl">{error}</div>
      )}
      {resultMsg && (
        <div className="text-sm text-deep bg-lime-soft p-3 rounded-xl">{resultMsg}</div>
      )}
      <Button type="submit" disabled={submitting} className="w-full">
        {submitting ? t.submitting : t.submit}
      </Button>
    </form>
  )
}
