import "server-only"
import { getRequestClient } from "@/lib/supabase/server"

/** Include retired crops too: operators still need to filter historic requests. */
export async function listCropOptions() {
  const db = await getRequestClient()
  const { data, error } = await db.from("crops").select("id, name_en, name_kn").order("name_en")
  if (error) throw new Error("crop_options_unavailable")
  return data ?? []
}
