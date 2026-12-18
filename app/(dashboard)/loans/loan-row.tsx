"use client"

import { useId, useState } from "react"
import { useRouter } from "next/navigation"
import { TableCell, TableRow } from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { fmt } from "@/lib/i18n/core"
import type { Dict } from "@/lib/i18n"
import { LOAN_STATUSES, type LoanStatus } from "@/lib/loans/shared"
import type { DashboardLoan } from "@/lib/data/loans"

const field = "min-h-11 w-full rounded-xl border border-input-line bg-white px-3 text-sm text-ink"
type T = Dict["loans"]

async function send(url: string, method: string, body?: unknown): Promise<{ ok: boolean; code: string; status: number }> {
  const res = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  let code = ""
  if (!res.ok && res.headers.get("content-type")?.includes("application/json")) {
    try {
      const json = (await res.json()) as { error?: unknown }
      if (typeof json.error === "string") code = json.error
    } catch {
      // keep empty code
    }
  }
  return { ok: res.ok, code, status: res.status }
}

const triState = (v: boolean | null) => (v === null ? "" : v ? "yes" : "no")
const fromTriState = (v: string) => (v === "" ? null : v === "yes")

export function LoanRow({ loan, readOnly, isKn, t }: { loan: DashboardLoan; readOnly: boolean; isKn: boolean; t: T }) {
  const router = useRouter()
  const ids = useId()
  const [busy, setBusy] = useState<"status" | "call" | "save" | null>(null)
  const [message, setMessage] = useState<{ tone: "ok" | "err"; text: string } | null>(null)
  const [form, setForm] = useState({
    has_kcc: triState(loan.has_kcc),
    bank_name: loan.bank_name ?? "",
    land_tenure: loan.land_tenure ?? "",
    store_months: loan.store_months?.toString() ?? "",
    overdue_loan: triState(loan.overdue_loan),
    notes: loan.notes ?? "",
  })

  const fail = (code: string, status: number) =>
    setMessage({ tone: "err", text: (t.errors as Record<string, string>)[code] ?? fmt(t.httpError, { status }) })

  async function run(kind: "status" | "call" | "save", url: string, method: string, body?: unknown, okText?: string) {
    setBusy(kind)
    setMessage(null)
    try {
      const r = await send(url, method, body)
      if (!r.ok) return fail(r.code, r.status)
      if (okText) setMessage({ tone: "ok", text: okText })
      router.refresh()
    } catch {
      setMessage({ tone: "err", text: t.network })
    } finally {
      setBusy(null)
    }
  }

  const save = () =>
    run(
      "save",
      `/api/loans/${loan.id}`,
      "PATCH",
      {
        has_kcc: fromTriState(form.has_kcc),
        bank_name: form.bank_name.trim() || null,
        land_tenure: form.land_tenure || null,
        store_months: form.store_months ? Number(form.store_months) : null,
        overdue_loan: fromTriState(form.overdue_loan),
        notes: form.notes.trim() || null,
      },
      t.saved,
    )

  const yn = (v: boolean | null) => (v === null ? t.unknown : v ? "✓" : "✗")
  const tone = loan.status === "approved" ? "success" : loan.status === "rejected" ? "danger" : loan.status === "interested" ? "open" : "pooled"

  return (
    <TableRow>
      <TableCell className="font-medium text-ink">{loan.farmer_phone_masked}</TableCell>
      <TableCell>{loan.village_name || "—"}</TableCell>
      <TableCell className="text-center text-sm">
        <span lang="kn" className="font-kn">{loan.crop_name_kn}</span>{isKn ? null : ` (${loan.crop_name_en})`}
      </TableCell>
      <TableCell className="text-right text-sm font-medium">{loan.quantity_qtl}</TableCell>
      <TableCell className="text-right text-sm">
        {loan.estimated_loan_rs != null ? `₹${loan.estimated_loan_rs.toLocaleString("en-IN")}` : "—"}
      </TableCell>
      <TableCell className="text-sm">{loan.warehouse_name || "—"}</TableCell>
      <TableCell className="min-w-44">
        <Badge tone={tone}>{t.statuses[loan.status]}</Badge>
        {!readOnly && (
          <select
            aria-label={t.thStatus}
            value={loan.status}
            disabled={busy !== null}
            onChange={(e) => run("status", `/api/loans/${loan.id}`, "PATCH", { status: e.target.value as LoanStatus })}
            className={`${field} mt-2`}
          >
            {LOAN_STATUSES.map((s) => (
              <option key={s} value={s}>{t.statuses[s]}</option>
            ))}
          </select>
        )}
      </TableCell>
      <TableCell className="min-w-56 text-sm">
        <ul className="m-0 list-none space-y-0.5 p-0 text-muted">
          <li>{t.kcc}: {yn(loan.has_kcc)}</li>
          <li>{t.bank}: {loan.bank_name || t.unknown}</li>
          <li>{t.land}: {loan.land_tenure ? t.tenure[loan.land_tenure] : t.unknown}</li>
          <li>{t.months}: {loan.store_months ?? t.unknown}</li>
          <li>{t.overdue}: {yn(loan.overdue_loan)}</li>
        </ul>
        {!readOnly && (
          <details className="mt-2">
            <summary className="inline-flex min-h-11 cursor-pointer items-center font-medium text-primary underline underline-offset-4">
              {t.edit}
            </summary>
            <div className="mt-2 space-y-3">
              <div>
                <label htmlFor={`${ids}-k`} className="mb-1 block text-xs font-medium text-muted">{t.kcc}</label>
                <select id={`${ids}-k`} value={form.has_kcc} onChange={(e) => setForm({ ...form, has_kcc: e.target.value })} className={field}>
                  <option value="">{t.unknown}</option>
                  <option value="yes">✓</option>
                  <option value="no">✗</option>
                </select>
              </div>
              <div>
                <label htmlFor={`${ids}-b`} className="mb-1 block text-xs font-medium text-muted">{t.bank}</label>
                <input id={`${ids}-b`} maxLength={100} value={form.bank_name} onChange={(e) => setForm({ ...form, bank_name: e.target.value })} className={field} />
              </div>
              <div>
                <label htmlFor={`${ids}-l`} className="mb-1 block text-xs font-medium text-muted">{t.land}</label>
                <select id={`${ids}-l`} value={form.land_tenure} onChange={(e) => setForm({ ...form, land_tenure: e.target.value })} className={field}>
                  <option value="">{t.unknown}</option>
                  <option value="own">{t.tenure.own}</option>
                  <option value="lease">{t.tenure.lease}</option>
                  <option value="other">{t.tenure.other}</option>
                </select>
              </div>
              <div>
                <label htmlFor={`${ids}-m`} className="mb-1 block text-xs font-medium text-muted">{t.months}</label>
                <select id={`${ids}-m`} value={form.store_months} onChange={(e) => setForm({ ...form, store_months: e.target.value })} className={field}>
                  <option value="">{t.unknown}</option>
                  {[1, 3, 6].map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor={`${ids}-o`} className="mb-1 block text-xs font-medium text-muted">{t.overdue}</label>
                <select id={`${ids}-o`} value={form.overdue_loan} onChange={(e) => setForm({ ...form, overdue_loan: e.target.value })} className={field}>
                  <option value="">{t.unknown}</option>
                  <option value="yes">✓</option>
                  <option value="no">✗</option>
                </select>
              </div>
              <div>
                <label htmlFor={`${ids}-n`} className="mb-1 block text-xs font-medium text-muted">{t.notes}</label>
                <textarea id={`${ids}-n`} maxLength={500} rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className={`${field} py-2`} />
              </div>
              <Button type="button" variant="secondary" disabled={busy !== null} onClick={save} className="w-full sm:w-auto">
                {busy === "save" ? t.saving : t.save}
              </Button>
            </div>
          </details>
        )}
      </TableCell>
      <TableCell className="min-w-40">
        {readOnly ? (
          <span className="text-xs text-muted-2">{t.readOnly}</span>
        ) : (
          <Button
            type="button"
            size="sm"
            disabled={busy !== null}
            onClick={() => run("call", `/api/loans/${loan.id}/collect`, "POST", undefined, t.callPlaced)}
            className="w-full"
          >
            {busy === "call" ? t.collecting : loan.called ? t.recollect : t.collect}
          </Button>
        )}
        {message && (
          <p
            role={message.tone === "err" ? "alert" : "status"}
            className={`mt-2 rounded-xl p-2 text-xs ${message.tone === "err" ? "bg-red-50 text-red-700" : "bg-lime-soft text-deep"}`}
          >
            {message.text}
          </p>
        )}
      </TableCell>
    </TableRow>
  )
}
