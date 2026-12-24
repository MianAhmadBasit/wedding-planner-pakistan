import { Suspense } from "react"
import { Check, Trash2 } from "lucide-react"

import { ActionForm, Field, SubmitButton } from "@/components/app/action-form"
import { NativeSelect, TextArea, TextInput } from "@/components/app/inputs"
import { EmptyState, PageHeader, PageSkeleton, Section, StatusPill } from "@/components/app/display"
import { Progress } from "@/components/ui/progress"
import { createTask, deleteTask, setTaskStatus, updateTask } from "@/features/tasks/actions"
import { getEvents, getMembers } from "@/features/weddings/queries"
import { requireWeddingPage } from "@/lib/authz"
import { daysUntil, formatDate } from "@/lib/dates"
import { TASK_PRIORITY_LABELS, TASK_STATUS_LABELS } from "@/lib/labels"
import { createClient } from "@/lib/supabase/server"
import { cn } from "@/lib/utils"

type Member = { user_id: string; fullName: string | null }
type Ev = { id: string; title: string }

function TaskFields({ prefix, members, events, defaults = {} }: {
  prefix: string
  members: Member[]
  events: Ev[]
  defaults?: { title?: string; description?: string | null; due_date?: string | null; assigned_to?: string | null; event_id?: string | null; priority?: string; status?: string; notes?: string | null }
}) {
  const id = (n: string) => `${prefix}${n}`
  return (
    <>
      <Field label="Task" name="title" htmlFor={id("title")} className="sm:col-span-2">
        <TextInput name="title" id={id("title")} defaultValue={defaults.title ?? ""} maxLength={160} />
      </Field>
      <Field label="Due date" name="dueDate" htmlFor={id("dueDate")}>
        <TextInput name="dueDate" id={id("dueDate")} type="date" defaultValue={defaults.due_date ?? ""} />
      </Field>
      <Field label="Priority" name="priority" htmlFor={id("priority")}>
        <NativeSelect name="priority" id={id("priority")} defaultValue={defaults.priority ?? "medium"}>
          {Object.entries(TASK_PRIORITY_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </NativeSelect>
      </Field>
      <Field label="Assigned to" name="assignedTo" htmlFor={id("assignedTo")}>
        <NativeSelect name="assignedTo" id={id("assignedTo")} defaultValue={defaults.assigned_to ?? ""}>
          <option value="">Nobody yet</option>
          {members.map((m) => <option key={m.user_id} value={m.user_id}>{m.fullName ?? "Family member"}</option>)}
        </NativeSelect>
      </Field>
      <Field label="Event" name="eventId" htmlFor={id("eventId")}>
        <NativeSelect name="eventId" id={id("eventId")} defaultValue={defaults.event_id ?? ""}>
          <option value="">Whole wedding</option>
          {events.map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}
        </NativeSelect>
      </Field>
      <Field label="Status" name="status" htmlFor={id("status")}>
        <NativeSelect name="status" id={id("status")} defaultValue={defaults.status ?? "todo"}>
          {Object.entries(TASK_STATUS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </NativeSelect>
      </Field>
      <Field label="Description" name="description" htmlFor={id("description")} className="sm:col-span-2">
        <TextArea name="description" id={id("description")} defaultValue={defaults.description ?? ""} maxLength={2000} rows={2} />
      </Field>
      <Field label="Notes" name="notes" htmlFor={id("notes")} className="sm:col-span-2">
        <TextArea name="notes" id={id("notes")} defaultValue={defaults.notes ?? ""} maxLength={4000} rows={2} />
      </Field>
    </>
  )
}

async function Checklist({
  params,
  searchParams,
}: {
  params: Promise<{ weddingId: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const { weddingId } = await params
  const sp = await searchParams
  const access = await requireWeddingPage(weddingId)
  const tz = access.user.timezone
  const filter = typeof sp.show === "string" && ["open", "done", "all"].includes(sp.show) ? sp.show : "open"
  const supabase = await createClient()
  const [members, events, tasksRes] = await Promise.all([
    getMembers(weddingId),
    getEvents(weddingId),
    supabase
      .from("wedding_tasks")
      .select("*")
      .eq("wedding_id", weddingId)
      .order("due_date", { ascending: true, nullsFirst: false })
      .order("sort_order"),
  ])
  const all = tasksRes.data ?? []
  const done = all.filter((t) => t.status === "done").length
  const tasks = filter === "all" ? all : filter === "done" ? all.filter((t) => t.status === "done") : all.filter((t) => t.status !== "done")
  const memberName = new Map(members.map((m) => [m.user_id, m.fullName ?? "Family member"]))
  const eventName = new Map(events.map((e) => [e.id, e.title]))

  return (
    <>
      <PageHeader title="Checklist" description="A ready-made plan you can edit. Due dates are counted back from your wedding date." />
      <div className="mb-6 rounded-xl border bg-card p-4">
        <p className="text-sm">
          <span className="font-semibold">{done}</span> of {all.length} tasks done
        </p>
        <Progress value={all.length ? (done / all.length) * 100 : 0} className="mt-2" aria-label="Checklist progress" />
      </div>

      <nav className="mb-4 flex gap-1 text-sm" aria-label="Filter tasks">
        {(["open", "done", "all"] as const).map((f) => (
          <a
            key={f}
            href={`?show=${f}`}
            aria-current={filter === f ? "page" : undefined}
            className={cn("rounded-full px-3 py-1 font-medium", filter === f ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted")}
          >
            {f === "open" ? "To do" : f === "done" ? "Done" : "All"}
          </a>
        ))}
      </nav>

      {tasks.length === 0 ? (
        <EmptyState title={filter === "done" ? "No completed tasks yet" : "Nothing left to do here"} />
      ) : (
        <ul className="divide-y rounded-xl border bg-card">
          {tasks.map((t) => {
            const overdue = t.status !== "done" && t.due_date ? daysUntil(t.due_date, tz) < 0 : false
            return (
              <li key={t.id} className="p-3 sm:p-4">
                <div className="flex items-start gap-3">
                  {access.canEdit ? (
                    <ActionForm action={setTaskStatus} successToast={false}>
                      <input type="hidden" name="weddingId" value={weddingId} />
                      <input type="hidden" name="id" value={t.id} />
                      <input type="hidden" name="status" value={t.status === "done" ? "todo" : "done"} />
                      <button
                        type="submit"
                        aria-label={t.status === "done" ? `Mark “${t.title}” as not done` : `Mark “${t.title}” as done`}
                        className={cn(
                          "mt-0.5 flex size-5 items-center justify-center rounded border-2",
                          t.status === "done" ? "border-success bg-success text-white" : "border-input bg-white hover:border-primary",
                        )}
                      >
                        {t.status === "done" ? <Check className="size-3.5" aria-hidden /> : null}
                      </button>
                    </ActionForm>
                  ) : null}
                  <div className="min-w-0 flex-1">
                    <p className={cn("font-medium", t.status === "done" && "text-muted-foreground line-through")}>{t.title}</p>
                    {t.description ? <p className="text-sm text-muted-foreground">{t.description}</p> : null}
                    <div className="mt-1 flex flex-wrap gap-1.5 text-xs">
                      {t.due_date ? (
                        <StatusPill tone={overdue ? "danger" : "neutral"}>{overdue ? "Overdue · " : "Due "}{formatDate(t.due_date)}</StatusPill>
                      ) : null}
                      <StatusPill tone={t.priority === "high" ? "warning" : "neutral"}>{TASK_PRIORITY_LABELS[t.priority]}</StatusPill>
                      {t.status === "in_progress" ? <StatusPill tone="primary">In progress</StatusPill> : null}
                      {t.assigned_to ? <StatusPill>{memberName.get(t.assigned_to)}</StatusPill> : null}
                      {t.event_id ? <StatusPill>{eventName.get(t.event_id)}</StatusPill> : null}
                    </div>
                    {access.canEdit ? (
                      <details className="mt-2">
                        <summary className="inline-flex cursor-pointer list-none text-xs font-medium text-primary hover:underline">Edit</summary>
                        <ActionForm action={updateTask} resetOnSuccess={false} className="mt-3 grid gap-3 sm:grid-cols-2">
                          <input type="hidden" name="weddingId" value={weddingId} />
                          <input type="hidden" name="id" value={t.id} />
                          <TaskFields prefix={`t-${t.id}-`} members={members} events={events} defaults={t} />
                          <div className="flex gap-2 sm:col-span-2">
                            <SubmitButton size="sm">Save task</SubmitButton>
                          </div>
                        </ActionForm>
                        <ActionForm action={deleteTask} confirmMessage={`Remove “${t.title}”?`} className="mt-2">
                          <input type="hidden" name="weddingId" value={weddingId} />
                          <input type="hidden" name="id" value={t.id} />
                          <SubmitButton variant="destructive" size="sm"><Trash2 /> Remove task</SubmitButton>
                        </ActionForm>
                      </details>
                    ) : null}
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {access.canEdit ? (
        <Section title="Add a task" className="mt-6">
          <ActionForm action={createTask} className="grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="weddingId" value={weddingId} />
            <TaskFields prefix="new-" members={members} events={events} />
            <SubmitButton className="self-start">Add task</SubmitButton>
          </ActionForm>
        </Section>
      ) : null}
    </>
  )
}

export default function ChecklistPage(props: PageProps<"/w/[weddingId]/checklist">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Checklist params={props.params} searchParams={props.searchParams} />
    </Suspense>
  )
}
