import "server-only"

import type { PostgrestError } from "@supabase/supabase-js"
import { z } from "zod"

import { AuthzError } from "@/lib/authz"

/** Uniform result for server actions; never leaks internal errors. */
export type ActionResult<T = undefined> =
  | { ok: true; data: T; message?: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string> }

export function ok<T>(data: T, message?: string): ActionResult<T> {
  return { ok: true, data, message }
}

export function fail(error: string, fieldErrors?: Record<string, string>): ActionResult<never> {
  return { ok: false, error, fieldErrors }
}

export function zodFail(error: z.ZodError): ActionResult<never> {
  const fieldErrors: Record<string, string> = {}
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_form"
    if (!fieldErrors[key]) fieldErrors[key] = issue.message
  }
  return { ok: false, error: "Please check the highlighted fields.", fieldErrors }
}

/** Map database errors to safe, human messages. */
export function dbFail(error: PostgrestError | { code?: string; message?: string } | null): ActionResult<never> {
  const code = error?.code
  const message = error?.message ?? ""
  switch (code) {
    case "P0001": // raised by our own validation triggers/functions: safe, user-facing text
    case "P0002":
      return fail(message)
    case "42501":
      return fail("You do not have permission to do that.")
    case "23503":
      return fail("This item is still used by other records (for example expenses or bookings), so it can't be removed.")
    case "23505":
      return fail("A record with these details already exists.")
    case "23514":
      return fail("Some values are outside the allowed range.")
    case "22P02":
    case "22023":
      return fail("Some values are invalid.")
    case "28000":
      return fail("Please sign in again.")
    default:
      console.error("[db error]", code, message)
      return fail("Something went wrong. Please try again.")
  }
}

/** Run an action body and convert thrown errors into ActionResults. */
export async function runAction<T>(fn: () => Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  try {
    return await fn()
  } catch (err) {
    if (err instanceof AuthzError) return fail(err.message)
    if (err instanceof z.ZodError) return zodFail(err)
    // Let Next.js control-flow errors (redirect/notFound) propagate.
    if (err && typeof err === "object" && "digest" in err) throw err
    console.error("[action error]", err)
    return fail("Something went wrong. Please try again.")
  }
}
