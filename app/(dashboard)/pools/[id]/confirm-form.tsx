"use client"

import { useId, useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

// Readable text for the error codes POST /api/pools/[id]/confirm returns.
const ERROR_MESSAGES: Record<string, string> = {
  pool_not_proposed:
    "This pool is no longer waiting for confirmation (it may already be confirmed). Refresh to see its status.",
  unauthorized: "Your session has expired. Sign in again.",
  forbidden: "Your account is not linked to this pool's FPO.",
  not_found: "Pool not found.",
}

async function readJson(res: Response): Promise<Record<string, unknown> | null> {
  if (!res.headers.get("content-type")?.includes("application/json")) return null
  try {
    return (await res.json()) as Record<string, unknown>
  } catch {
    return null
  }
}

export function ConfirmPoolForm({ poolId }: { poolId: string }) {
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
        setError(ERROR_MESSAGES[code] ?? `Could not confirm pool (HTTP ${res.status}).`)
        if (code === "pool_not_proposed") router.refresh()
      } else {
        const calls = typeof json?.calls_started === "number" ? json.calls_started : 0
        setResultMsg(`Started ${calls} confirmation call(s).`)
        router.refresh()
      }
    } catch {
      setError("Network error while confirming pool")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 max-w-md">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label htmlFor={dateId} className="block text-sm font-medium text-gray-700 mb-1">
            Pickup date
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
          <label htmlFor={placeId} className="block text-sm font-medium text-gray-700 mb-1">
            Pickup place
          </label>
          <Input
            id={placeId}
            required
            value={pickupPlace}
            onChange={(e) => setPickupPlace(e.target.value)}
            placeholder="e.g. Mulbagal bus stand"
          />
        </div>
      </div>
      <div>
        <label htmlFor={vehicleId} className="block text-sm font-medium text-gray-700 mb-1">
          Vehicle note
        </label>
        <Input
          id={vehicleId}
          value={vehicleNote}
          onChange={(e) => setVehicleNote(e.target.value)}
          placeholder="e.g. Tata 407, KA-07-XXXX"
        />
      </div>
      {error && (
        <div role="alert" className="text-sm text-red-600 bg-red-50 p-3 rounded-lg">{error}</div>
      )}
      {resultMsg && (
        <div className="text-sm text-green-700 bg-green-50 p-3 rounded-lg">{resultMsg}</div>
      )}
      <Button type="submit" disabled={submitting} className="w-full">
        {submitting ? "Starting calls..." : "Confirm pool and notify members"}
      </Button>
    </form>
  )
}
