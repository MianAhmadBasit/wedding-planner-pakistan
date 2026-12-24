import "server-only"

import { createClient } from "@supabase/supabase-js"

import { publicEnv } from "@/lib/env"
import type { Database } from "./database.types"

/**
 * Service-role client. BYPASSES RLS. Server-only (the "server-only" import
 * fails the build if this file is ever imported into client code).
 * Use only for trusted maintenance tasks — never with user-supplied IDs
 * without an explicit authorisation check first.
 */
export function createAdminClient() {
  const secret = process.env.SUPABASE_SECRET_KEY
  if (!secret) throw new Error("SUPABASE_SECRET_KEY is not configured")
  return createClient<Database>(publicEnv.supabaseUrl, secret, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}
