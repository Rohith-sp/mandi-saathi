// Pure helpers for hand-entered retail prices (T4.6). No I/O.
import { z } from "zod"

export const RS_PER_QTL_TO_PER_KG = 100 // 1 quintal = 100 kg

export const retailRowSchema = z.object({
  store: z.string().trim().min(1).max(80),
  crop_id: z.string().trim().min(1),
  price_rs_per_kg: z.coerce.number().positive().max(2000),
  price_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "price_date must be YYYY-MM-DD"),
  source_url: z
    .string()
    .trim()
    .url()
    .refine((u) => /^https?:\/\//i.test(u), "source_url must be http(s)"),
  note: z.string().trim().max(300).optional(),
})
export type RetailRow = z.infer<typeof retailRowSchema>

/**
 * Share of the retail price that the mandi modal price represents, in percent.
 * mandi price is Rs/quintal, retail is Rs/kg. A proxy only: the mandi modal is not the
 * farm-gate price a farmer actually receives.
 */
export function farmerSharePct(mandiModalRsPerQtl: number, retailRsPerKg: number): number | null {
  if (!(mandiModalRsPerQtl > 0) || !(retailRsPerKg > 0)) return null
  return (mandiModalRsPerQtl / RS_PER_QTL_TO_PER_KG / retailRsPerKg) * 100
}
