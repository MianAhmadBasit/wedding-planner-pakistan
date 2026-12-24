"use server"

import { refresh } from "next/cache"
import { z } from "zod"

import { dbFail, ok, runAction, type ActionResult } from "@/lib/action-result"
import { assertWeddingEditor } from "@/lib/authz"
import { formObject, optionalDate, optionalText, optionalUuid, requiredText, uuid } from "@/lib/forms"
import { createClient } from "@/lib/supabase/server"

const status = z.enum(["todo", "in_progress", "done"])
const priority = z.enum(["low", "medium", "high"])

const taskSchema = z.object({
  weddingId: uuid,
  title: requiredText(160, "Task"),
  description: optionalText(2000),
  dueDate: optionalDate,
  assignedTo: optionalUuid,
  eventId: optionalUuid,
  priority: priority.default("medium"),
  status: status.default("todo"),
  notes: optionalText(4000),
})

function row(input: z.infer<typeof taskSchema>) {
  return {
    title: input.title,
    description: input.description,
    due_date: input.dueDate,
    assigned_to: input.assignedTo,
    event_id: input.eventId,
    priority: input.priority,
    status: input.status,
    notes: input.notes,
  }
}

export async function createTask(_prev: unknown, formData: FormData): Promise<ActionResult<null>> {
  return runAction(async () => {
    const input = taskSchema.parse(formObject(formData))
    await assertWeddingEditor(input.weddingId)
    const supabase = await createClient()
    const { error } = await supabase.from("wedding_tasks").insert({ ...row(input), wedding_id: input.weddingId, sort_order: 1000 })
    if (error) return dbFail(error)
    refresh()
    return ok(null, "Task added.")
  })
}

export async function updateTask(_prev: unknown, formData: FormData): Promise<ActionResult<null>> {
  return runAction(async () => {
    const id = uuid.parse(formData.get("id"))
    const input = taskSchema.parse(formObject(formData))
    await assertWeddingEditor(input.weddingId)
    const supabase = await createClient()
    const { error } = await supabase.from("wedding_tasks").update(row(input)).eq("id", id).eq("wedding_id", input.weddingId)
    if (error) return dbFail(error)
    refresh()
    return ok(null, "Task saved.")
  })
}

export async function setTaskStatus(_prev: unknown, formData: FormData): Promise<ActionResult<null>> {
  return runAction(async () => {
    const input = z.object({ weddingId: uuid, id: uuid, status }).parse(formObject(formData))
    await assertWeddingEditor(input.weddingId)
    const supabase = await createClient()
    const { error } = await supabase.from("wedding_tasks").update({ status: input.status }).eq("id", input.id).eq("wedding_id", input.weddingId)
    if (error) return dbFail(error)
    refresh()
    return ok(null)
  })
}

export async function deleteTask(_prev: unknown, formData: FormData): Promise<ActionResult<null>> {
  return runAction(async () => {
    const input = z.object({ weddingId: uuid, id: uuid }).parse(formObject(formData))
    await assertWeddingEditor(input.weddingId)
    const supabase = await createClient()
    const { error } = await supabase.from("wedding_tasks").delete().eq("id", input.id).eq("wedding_id", input.weddingId)
    if (error) return dbFail(error)
    refresh()
    return ok(null, "Task removed.")
  })
}
