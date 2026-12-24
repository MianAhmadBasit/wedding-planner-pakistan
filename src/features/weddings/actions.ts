"use server"

import { refresh } from "next/cache"
import { redirect } from "next/navigation"
import { z } from "zod"

import { dbFail, fail, ok, runAction, type ActionResult } from "@/lib/action-result"
import { assertSignedIn, assertWeddingEditor, assertWeddingOwner } from "@/lib/authz"
import {
  checkbox,
  formObject,
  intField,
  money,
  optionalDate,
  optionalInt,
  optionalPhone,
  optionalText,
  optionalUuid,
  requiredText,
  uuid,
} from "@/lib/forms"
import { EVENT_TYPE_LABELS, EVENT_TYPES } from "@/lib/labels"
import { toDbAmount } from "@/lib/money"
import { createClient } from "@/lib/supabase/server"
import type { Database } from "@/lib/supabase/database.types"

type EventType = Database["public"]["Enums"]["event_type"]

const tier = z.enum(["simple", "standard", "premium", "luxury"], { message: "Choose a wedding style." })

const weddingFields = z.object({
  title: requiredText(120, "Wedding name"),
  weddingDate: optionalDate,
  dateIsApproximate: checkbox,
  cityId: optionalUuid,
  customCityName: optionalText(80),
  guestCount: intField("Guest count", 0, 100000),
  totalBudget: money("Total budget"),
  style: tier,
})

function eventsFrom(formData: FormData) {
  const types = formData
    .getAll("events")
    .filter((v): v is string => typeof v === "string")
    .filter((v): v is EventType => (EVENT_TYPES as string[]).includes(v) && v !== "custom")
  return [...new Set(types)].map((t) => ({ event_type: t, title: EVENT_TYPE_LABELS[t] }))
}

async function insertWedding(input: z.infer<typeof weddingFields>, events: { event_type: string; title: string }[]) {
  const supabase = await createClient()
  return supabase.rpc("create_wedding", {
    p_title: input.title,
    p_wedding_date: input.weddingDate as string,
    p_date_is_approximate: input.dateIsApproximate,
    p_city_id: input.cityId as string,
    p_custom_city_name: input.customCityName as string,
    p_guest_count: input.guestCount,
    p_total_budget: toDbAmount(input.totalBudget),
    p_style: input.style,
    p_events: events,
  })
}

const onboardingSchema = z
  .object({
    fullName: requiredText(120, "Your name"),
    phone: optionalPhone,
    profileCityId: optionalUuid,
    language: z.enum(["en", "ur"]).default("en"),
    accountType: z.enum(["customer", "planner", "vendor"], { message: "Choose how you will use the app." }),
  })
  .strict()

export async function completeOnboarding(_prev: unknown, formData: FormData): Promise<ActionResult<null>> {
  let destination: string | null = null
  const result = await runAction<null>(async () => {
    await assertSignedIn()
    const raw = formObject(formData)
    const profile = onboardingSchema.parse({
      fullName: raw.fullName,
      phone: raw.phone,
      profileCityId: raw.cityId,
      language: raw.language || "en",
      accountType: raw.accountType,
    })

    // Validate the wedding before touching the profile, so errors don't leave a half-finished onboarding.
    let wedding: z.infer<typeof weddingFields> | null = null
    if (profile.accountType === "customer") {
      wedding = weddingFields.parse({ ...raw, title: raw.title || `${profile.fullName.split(" ")[0]}'s wedding` })
    }

    const supabase = await createClient()
    const { error } = await supabase.rpc("complete_onboarding", {
      p_full_name: profile.fullName,
      p_phone: profile.phone as string,
      p_city_id: profile.profileCityId as string,
      p_language: profile.language,
      p_account_type: profile.accountType,
    })
    if (error) return dbFail(error)

    if (wedding) {
      const { data: weddingId, error: wError } = await insertWedding(wedding, eventsFrom(formData))
      if (wError) return dbFail(wError)
      destination = `/w/${weddingId}`
    } else {
      destination = "/pending"
    }
    return ok(null)
  })
  if (result.ok && destination) redirect(destination)
  return result
}

export async function createWedding(_prev: unknown, formData: FormData): Promise<ActionResult<null>> {
  let destination: string | null = null
  const result = await runAction<null>(async () => {
    await assertSignedIn()
    const input = weddingFields.parse(formObject(formData))
    const { data, error } = await insertWedding(input, eventsFrom(formData))
    if (error) return dbFail(error)
    destination = `/w/${data}`
    return ok(null)
  })
  if (result.ok && destination) redirect(destination)
  return result
}

const updateSchema = weddingFields.extend({
  weddingId: uuid,
  nearThresholdPct: optionalInt("Near-limit threshold", 50, 100),
  contingencyPct: z
    .string()
    .optional()
    .transform((v) => (v === undefined || v.trim() === "" ? null : Number(v)))
    .pipe(z.number({ message: "Contingency must be a number." }).min(0, "Contingency must be 0–25%.").max(25, "Contingency must be 0–25%.").nullable()),
})

export async function updateWedding(_prev: unknown, formData: FormData): Promise<ActionResult<null>> {
  return runAction(async () => {
    const input = updateSchema.parse(formObject(formData))
    await assertWeddingEditor(input.weddingId)
    const supabase = await createClient()
    const { error } = await supabase
      .from("weddings")
      .update({
        title: input.title,
        wedding_date: input.weddingDate,
        date_is_approximate: input.dateIsApproximate,
        city_id: input.cityId,
        custom_city_name: input.customCityName,
        guest_count: input.guestCount,
        total_budget: toDbAmount(input.totalBudget),
        style: input.style,
        near_threshold_pct: input.nearThresholdPct,
        contingency_pct: input.contingencyPct,
      })
      .eq("id", input.weddingId)
    if (error) return dbFail(error)
    refresh()
    return ok(null, "Wedding details saved.")
  })
}

const inviteSchema = z.object({
  weddingId: uuid,
  email: z.email({ message: "Enter a valid email address." }).max(254),
  role: z.enum(["editor", "viewer"], { message: "Choose an access level." }),
})

export async function inviteMember(_prev: unknown, formData: FormData): Promise<ActionResult<{ link: string }>> {
  return runAction(async () => {
    const input = inviteSchema.parse(formObject(formData))
    await assertWeddingOwner(input.weddingId)
    const supabase = await createClient()
    const { data, error } = await supabase
      .from("wedding_invitations")
      .insert({ wedding_id: input.weddingId, email: input.email.toLowerCase(), member_role: input.role })
      .select("token")
      .single()
    if (error) {
      if (error.code === "23505") return fail("There is already an open invitation for this email.")
      return dbFail(error)
    }
    refresh()
    return ok({ link: `/invite/${data.token}` }, "Invitation created. Share the link with your family member.")
  })
}

const idSchema = z.object({ weddingId: uuid, id: uuid })

export async function revokeInvitation(_prev: unknown, formData: FormData): Promise<ActionResult<null>> {
  return runAction(async () => {
    const input = idSchema.parse(formObject(formData))
    await assertWeddingOwner(input.weddingId)
    const supabase = await createClient()
    const { error } = await supabase
      .from("wedding_invitations")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", input.id)
      .eq("wedding_id", input.weddingId)
    if (error) return dbFail(error)
    refresh()
    return ok(null, "Invitation revoked.")
  })
}

export async function removeMember(_prev: unknown, formData: FormData): Promise<ActionResult<null>> {
  return runAction(async () => {
    const input = idSchema.parse(formObject(formData))
    await assertWeddingOwner(input.weddingId)
    const supabase = await createClient()
    const { error } = await supabase
      .from("wedding_members")
      .delete()
      .eq("id", input.id)
      .eq("wedding_id", input.weddingId)
      .neq("member_role", "owner")
    if (error) return dbFail(error)
    refresh()
    return ok(null, "Member removed.")
  })
}

export async function acceptInvitation(_prev: unknown, formData: FormData): Promise<ActionResult<null>> {
  let destination: string | null = null
  const result = await runAction<null>(async () => {
    await assertSignedIn()
    const token = uuid.parse(formData.get("token"))
    const supabase = await createClient()
    const { data, error } = await supabase.rpc("accept_wedding_invitation", { p_token: token })
    if (error) return dbFail(error)
    destination = `/w/${data}`
    return ok(null)
  })
  if (result.ok && destination) redirect(destination)
  return result
}

export async function markNotificationsRead(): Promise<void> {
  const user = await assertSignedIn()
  const supabase = await createClient()
  await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", user.id).is("read_at", null)
  refresh()
}
