import { Suspense } from "react"
import { ArrowDown, ArrowUp, MapPin, Trash2 } from "lucide-react"

import { ActionForm, SubmitButton } from "@/components/app/action-form"
import { EmptyState, MoneyText, PageHeader, PageSkeleton, Section, StatusPill } from "@/components/app/display"
import { createEvent, deleteEvent, moveEvent, updateEvent } from "@/features/events/actions"
import { EventFields } from "@/features/events/components/event-fields"
import { getEventSummary, getEvents, getWedding } from "@/features/weddings/queries"
import { requireWeddingPage } from "@/lib/authz"
import { formatDateTime } from "@/lib/dates"
import { EVENT_STATUS_LABELS, EVENT_TYPE_LABELS } from "@/lib/labels"
import { toPaisa } from "@/lib/money"

async function Events({ params }: { params: Promise<{ weddingId: string }> }) {
  const { weddingId } = await params
  const access = await requireWeddingPage(weddingId)
  const tz = access.user.timezone
  const [wedding, events, summary] = await Promise.all([getWedding(weddingId), getEvents(weddingId), getEventSummary(weddingId)])
  if (!wedding) return null
  const totals = new Map(summary.filter((s) => s.event_id).map((s) => [s.event_id, s]))

  return (
    <>
      <PageHeader title="Events" description="Each event can have its own date, venue, guests and budget." />

      {events.length === 0 ? (
        <EmptyState title="No events yet" description="Add Mehndi, Baraat, Walima or any event you are planning." />
      ) : (
        <ol className="space-y-3">
          {events.map((e, i) => {
            const t = totals.get(e.id)
            const guests = e.guest_count ?? wedding.guest_count
            return (
              <li key={e.id} className="rounded-xl border bg-card">
                <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-semibold">{e.title}</h2>
                      <StatusPill>{EVENT_TYPE_LABELS[e.event_type]}</StatusPill>
                      <StatusPill tone={e.status === "confirmed" || e.status === "completed" ? "success" : e.status === "cancelled" ? "danger" : "neutral"}>
                        {EVENT_STATUS_LABELS[e.status]}
                      </StatusPill>
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {e.starts_at ? formatDateTime(e.starts_at, tz) : "Date not set"} · {guests.toLocaleString("en-US")} guests
                    </p>
                    {e.venue_name ? (
                      <p className="mt-0.5 flex items-center gap-1 text-sm text-muted-foreground">
                        <MapPin className="size-3.5" aria-hidden /> {e.venue_name}
                        {e.venue_address ? `, ${e.venue_address}` : ""}
                      </p>
                    ) : null}
                  </div>
                  <dl className="grid grid-cols-3 gap-3 text-right text-xs sm:min-w-72">
                    <div>
                      <dt className="text-muted-foreground">Budget</dt>
                      <dd className="font-medium"><MoneyText value={e.event_budget} /></dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Booked + spent</dt>
                      <dd className="font-medium"><MoneyText value={t ? toPaisa(t.committed) + toPaisa(t.actual) : 0} /></dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Paid</dt>
                      <dd className="font-medium"><MoneyText value={t?.paid ?? 0} /></dd>
                    </div>
                  </dl>
                </div>
                {access.canEdit ? (
                  <div className="flex flex-wrap items-center gap-1 border-t px-4 py-2">
                    <ActionForm action={moveEvent} successToast={false}>
                      <input type="hidden" name="weddingId" value={weddingId} />
                      <input type="hidden" name="id" value={e.id} />
                      <input type="hidden" name="direction" value="up" />
                      <SubmitButton variant="ghost" size="sm" className={i === 0 ? "invisible" : undefined}>
                        <ArrowUp /> <span className="sr-only">Move {e.title} up</span>
                      </SubmitButton>
                    </ActionForm>
                    <ActionForm action={moveEvent} successToast={false}>
                      <input type="hidden" name="weddingId" value={weddingId} />
                      <input type="hidden" name="id" value={e.id} />
                      <input type="hidden" name="direction" value="down" />
                      <SubmitButton variant="ghost" size="sm" className={i === events.length - 1 ? "invisible" : undefined}>
                        <ArrowDown /> <span className="sr-only">Move {e.title} down</span>
                      </SubmitButton>
                    </ActionForm>
                    <details className="group flex-1">
                      <summary className="inline-flex cursor-pointer list-none items-center rounded-md px-2 py-1 text-sm font-medium text-primary hover:bg-muted">
                        Edit
                      </summary>
                      <div className="mt-3 pb-2">
                        <ActionForm action={updateEvent} resetOnSuccess={false} className="space-y-4">
                          <input type="hidden" name="weddingId" value={weddingId} />
                          <input type="hidden" name="id" value={e.id} />
                          <EventFields defaults={e} tz={tz} weddingGuests={wedding.guest_count} />
                          <SubmitButton>Save event</SubmitButton>
                        </ActionForm>
                      </div>
                    </details>
                    <ActionForm action={deleteEvent} confirmMessage={`Remove the event “${e.title}”? Linked expenses and bookings will be kept.`}>
                      <input type="hidden" name="weddingId" value={weddingId} />
                      <input type="hidden" name="id" value={e.id} />
                      <SubmitButton variant="destructive" size="sm">
                        <Trash2 /> Remove
                      </SubmitButton>
                    </ActionForm>
                  </div>
                ) : null}
              </li>
            )
          })}
        </ol>
      )}

      {access.canEdit ? (
        <Section title="Add an event" className="mt-6">
          <ActionForm action={createEvent} className="space-y-4">
            <input type="hidden" name="weddingId" value={weddingId} />
            <EventFields tz={tz} weddingGuests={wedding.guest_count} />
            <SubmitButton>Add event</SubmitButton>
          </ActionForm>
        </Section>
      ) : null}
    </>
  )
}

export default function EventsPage(props: PageProps<"/w/[weddingId]/events">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Events params={props.params} />
    </Suspense>
  )
}
