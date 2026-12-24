import "server-only"

import { notFound, redirect } from "next/navigation"
import { cache } from "react"

import { createClient } from "@/lib/supabase/server"
import type { Database } from "@/lib/supabase/database.types"

/**
 * Data Access Layer: the single place that resolves "who is asking" and
 * "what may they do". RLS enforces the same rules in the database; these
 * checks give clear errors/redirects and stop work early.
 */

export type MemberRole = Database["public"]["Enums"]["member_role"]
export type AppRole = Database["public"]["Enums"]["app_role"]

export type CurrentUser = {
  id: string
  email: string
  fullName: string | null
  accountType: Database["public"]["Enums"]["account_type"]
  onboarded: boolean
  roles: AppRole[]
  language: Database["public"]["Enums"]["app_language"]
  timezone: string
}

/** Current user or null. Deduplicated per request. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const supabase = await createClient()
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) return null

  const [{ data: profile }, { data: roles }] = await Promise.all([
    supabase
      .from("profiles")
      .select("full_name, account_type, onboarding_completed_at, preferred_language, timezone")
      .eq("id", auth.user.id)
      .maybeSingle(),
    supabase.from("user_roles").select("role").eq("user_id", auth.user.id),
  ])

  return {
    id: auth.user.id,
    email: auth.user.email ?? "",
    fullName: profile?.full_name ?? null,
    accountType: profile?.account_type ?? "customer",
    onboarded: Boolean(profile?.onboarding_completed_at),
    roles: (roles ?? []).map((r) => r.role),
    language: profile?.preferred_language ?? "en",
    timezone: profile?.timezone ?? "Asia/Karachi",
  }
})

/** For pages: redirect to login when signed out. */
export async function requireUser(next?: string): Promise<CurrentUser> {
  const user = await getCurrentUser()
  if (!user) redirect(next ? `/login?next=${encodeURIComponent(next)}` : "/login")
  return user
}

/** For pages: redirect to onboarding until it is complete. */
export async function requireOnboardedUser(next?: string): Promise<CurrentUser> {
  const user = await requireUser(next)
  if (!user.onboarded) redirect("/onboarding")
  return user
}

export async function requireAdminPage(): Promise<CurrentUser> {
  const user = await requireUser("/admin")
  if (!user.roles.includes("admin")) notFound()
  return user
}

export type WeddingAccess = {
  user: CurrentUser
  weddingId: string
  role: MemberRole
  canEdit: boolean
  isOwner: boolean
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Resolve the caller's role in a wedding. Returns null if no access. */
export const getWeddingAccess = cache(async (weddingId: string): Promise<WeddingAccess | null> => {
  if (!UUID_RE.test(weddingId)) return null
  const user = await getCurrentUser()
  if (!user) return null
  const supabase = await createClient()
  const { data } = await supabase
    .from("wedding_members")
    .select("member_role")
    .eq("wedding_id", weddingId)
    .eq("user_id", user.id)
    .maybeSingle()
  if (!data) return null
  return {
    user,
    weddingId,
    role: data.member_role,
    canEdit: data.member_role === "owner" || data.member_role === "editor",
    isOwner: data.member_role === "owner",
  }
})

/** For pages: 404 if the wedding doesn't exist or isn't shared with the user (no IDOR hints). */
export async function requireWeddingPage(weddingId: string): Promise<WeddingAccess> {
  await requireOnboardedUser(`/w/${weddingId}`)
  const access = await getWeddingAccess(weddingId)
  if (!access) notFound()
  return access
}

export class AuthzError extends Error {
  constructor(message = "You do not have permission to do that.") {
    super(message)
    this.name = "AuthzError"
  }
}

/** For server actions. Throws AuthzError (mapped to a friendly result). */
export async function assertWeddingEditor(weddingId: string): Promise<WeddingAccess> {
  const access = await getWeddingAccess(weddingId)
  if (!access) throw new AuthzError("Wedding not found.")
  if (!access.canEdit) throw new AuthzError("You have view-only access to this wedding.")
  return access
}

export async function assertWeddingOwner(weddingId: string): Promise<WeddingAccess> {
  const access = await getWeddingAccess(weddingId)
  if (!access) throw new AuthzError("Wedding not found.")
  if (!access.isOwner) throw new AuthzError("Only the wedding owner can do that.")
  return access
}

export async function assertSignedIn(): Promise<CurrentUser> {
  const user = await getCurrentUser()
  if (!user) throw new AuthzError("Please sign in again.")
  return user
}

export async function assertAdmin(): Promise<CurrentUser> {
  const user = await getCurrentUser()
  if (!user || !user.roles.includes("admin")) throw new AuthzError("Admin access required.")
  return user
}
