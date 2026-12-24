import "server-only"

import { createServerClient } from "@supabase/ssr"
import { io } from "next/cache"
import { cookies } from "next/headers"

import { publicEnv } from "@/lib/env"
import type { Database } from "./database.types"

/**
 * Per-request Supabase client acting as the signed-in user. RLS applies to
 * every query. Reads cookies, so callers must render inside <Suspense>.
 */
export async function createClient() {
  // The auth client reads Date.now() to check session expiry. With Cache
  // Components that must happen at request time, never in the static shell.
  await io()
  const cookieStore = await cookies()
  return createServerClient<Database>(publicEnv.supabaseUrl, publicEnv.supabaseKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll()
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options))
        } catch {
          // Called from a Server Component: cookies are read-only there.
          // The proxy refreshes the session, so this is safe to ignore.
        }
      },
    },
  })
}

export type ServerSupabase = Awaited<ReturnType<typeof createClient>>
