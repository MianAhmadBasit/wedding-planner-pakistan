"use server"

import { refresh } from "next/cache"
import { z } from "zod"

import { dbFail, fail, ok, runAction, type ActionResult } from "@/lib/action-result"
import { assertWeddingEditor } from "@/lib/authz"
import { localInputToUtcIso } from "@/lib/dates"
import { formObject, optionalInt, optionalMoney, optionalText, requiredText, uuid } from "@/lib/forms"
import { EVENT_TYPES } from "@/lib/labels"
import { toDbAmount } from "@/lib/money"
import { createClient } from "@/lib/supabase/server"

const eventSchema = z
  .object({
    weddingId: uuid,
    eventType: z.enum(EVENT_TYPES as [string, ...string[]], { message: "Choose an event type." }),
    title: requiredText(120, "Event name"),
    startsAt: z.string().optional(),
    endsAt: z.string().optional(),
    venueName: optionalText(160),
    venueAddress: optionalText(300),
    guestCount: optionalInt("Guests", 0, 100000),
    eventBudget: optionalMoney("Event budget"),
    status: z.enum(["draft", "planning", "confirmed", "completed", "cancelled"]).default("planning"),
    notes: optionalText(4000),
  })
  .transform((v, ctx) => {
    const startsAt = localInputToUtcIso(v.startsAt)
    const endsAt = localInputToUtcIso(v.endsAt)
    if (v.startsAt && !startsAt) ctx.addIssue({ code: "custom", path: ["startsAt"], message: "Enter a valid start date and time." })
    if (v.endsAt && !endsAt) ctx.addIssue({ code: "custom", path: ["endsAt"], message: "Enter a valid end date and time." })
    if (startsAt && endsAt && endsAt <= startsAt) ctx.addIssue({ code: "custom", path: ["endsAt"], message: "End time must be after the start." })
    return { ...v, startsAt, endsAt }
  })

function row(input: z.infer<typeof eventSchema>) {
  return {
    event_type: input.eventType as (typeof EVENT_TYPES)[number],
    title: input.title,
    starts_at: input.startsAt,
    ends_at: input.endsAt,
    venue_name: input.venueName,
    venue_address: input.venueAddress,
    guest_count: input.guestCount,
    event_budget: input.eventBudget === null ? null : toDbAmount(input.eventBudget),
    status: input.status,
    notes: input.notes,
  }
}

export async function createEvent(_prev: unknown, formData: FormData): Promise<ActionResult<null>> {
  return runAction(async () => {
    const input = eventSchema.parse(formObject(formData))
    await assertWeddingEditor(input.weddingId)
    const supabase = await createClient()
    const { data: last } = await supabase
      .from("events")
      .select("sort_order")
      .eq("wedding_id", input.weddingId)
      .order("sort_order", { ascending: false })
      .limit(1)
      .maybeSingle()
    const { error } = await supabase
      .from("events")
      .insert({ ...row(input), wedding_id: input.weddingId, sort_order: (last?.sort_order ?? 0) + 1 })
    if (error) return dbFail(error)
    refresh()
    return ok(null, "Event added.")
  })
}

export async function updateEvent(_prev: unknown, formData: FormData): Promise<ActionResult<null>> {
  return runAction(async () => {
    const id = uuid.parse(formData.get("id"))
    const input = eventSchema.parse(formObject(formData))
    await assertWeddingEditor(input.weddingId)
    const supabase = await createClient()
    const { error } = await supabase.from("events").update(row(input)).eq("id", id).eq("wedding_id", input.weddingId)
    if (error) return dbFail(error)
    refresh()
    return ok(null, "Event saved.")
  })
}

const idSchema = z.object({ weddingId: uuid, id: uuid })

export async function deleteEvent(_prev: unknown, formData: FormData): Promise<ActionResult<null>> {
  return runAction(async () => {
    const input = idSchema.parse(formObject(formData))
    await assertWeddingEditor(input.weddingId)
    const supabase = await createClient()
    const { error } = await supabase.from("events").delete().eq("id", input.id).eq("wedding_id", input.weddingId)
    if (error) return dbFail(error)
    refresh()
    return ok(null, "Event removed. Linked expenses and bookings were kept.")
  })
}

const moveSchema = z.object({ weddingId: uuid, id: uuid, direction: z.enum(["up", "down"]) })

export async function moveEvent(_prev: unknown, formData: FormData): Promise<ActionResult<null>> {
  return runAction(async () => {
    const input = moveSchema.parse(formObject(formData))
    await assertWeddingEditor(input.weddingId)
    const supabase = await createClient()
    const { data: events, error: readError } = await supabase
      .from("events")
      .select("id")
      .eq("wedding_id", input.weddingId)
      .order("sort_order")
    if (readError) return dbFail(readError)
    const ids = (events ?? []).map((e) => e.id)
    const i = ids.indexOf(input.id)
    const j = input.direction === "up" ? i - 1 : i + 1
    if (i < 0 || j < 0 || j >= ids.length) return fail("This event can't move further.")
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
    const { error } = await supabase.rpc("reorder_events", { p_wedding_id: input.weddingId, p_event_ids: ids })
    if (error) return dbFail(error)
    refresh()
    return ok(null)
  })
}
