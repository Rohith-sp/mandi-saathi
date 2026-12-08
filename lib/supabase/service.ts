import { createClient, type SupabaseClient } from "@supabase/supabase-js"
import type { Database } from "./types"

/** Supabase client typed with the generated schema. */
export type Db = SupabaseClient<Database>

/**
 * Service-role Supabase client (bypasses RLS).
 * Used by server-only API routes (via lib/supabase/server.ts) and CLI scripts.
 */
export function createServiceClient(): Db {
  return createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}
