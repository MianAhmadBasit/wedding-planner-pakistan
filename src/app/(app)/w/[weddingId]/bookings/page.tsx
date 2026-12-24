import { Suspense } from "react"
import { Trash2 } from "lucide-react"

import { ActionForm, Field, SubmitButton } from "@/components/app/action-form"
import { CheckboxField, MoneyInput, NativeSelect, TextArea, TextInput } from "@/components/app/inputs"
import { EmptyState, MoneyText, PageHeader, PageSkeleton, Section, StatusPill, paymentStatusTone } from "@/components/app/display"
import { addInstalment, createBooking, deleteBooking, deleteInstalment, updateBooking } from "@/features/finance/actions"
import { getBudgetCategories, getEvents } from "@/features/weddings/queries"
import { requireWeddingPage } from "@/lib/authz"
import { formatDate } from "@/lib/dates"
import { BOOKING_STATUS_LABELS, INSTALMENT_KIND_LABELS, PAYMENT_METHOD_LABELS, PAYMENT_STATUS_LABELS } from "@/lib/labels"
import { paisaToInput, toPaisa } from "@/lib/money"
import { createClient } from "@/lib/supabase/server"

async function Bookings({ params }: { params: Promise<{ weddingId: string }> }) {
  const { weddingId } = await params
  const access = await requireWeddingPage(weddingId)
  const supabase = await createClient()
  const [categories, events, bookingsRes, balancesRes, instalmentsRes] = await Promise.all([
    getBudgetCategories(weddingId),
    getEvents(weddingId),
    supabase.from("bookings").select("*").eq("wedding_id", weddingId).order("created_at", { ascending: false }),
    supabase.from("booking_balances").select("booking_id, net_paid, balance").eq("wedding_id", weddingId),
    supabase.from("booking_instalment_status").select("*").eq("wedding_id", weddingId).order("due_date", { nullsFirst: false }),
  ])
  const bookings = bookingsRes.data ?? []
  const balances = new Map((balancesRes.data ?? []).map((b) => [b.booking_id, b]))
  const instalments = instalmentsRes.data ?? []
  const catName = new Map(categories.map((c) => [c.id, c.name]))
  const eventName = new Map(events.map((e) => [e.id, e.title]))

  return (
    <>
      <PageHeader
        title="Bookings"
        description="Vendors you have agreed terms with. Confirmed and completed bookings count as committed spend."
      />

      {bookings.length === 0 ? (
        <EmptyState title="No bookings yet" description="When you agree a price with a vendor, record it here with any deposit and instalments." />
      ) : (
        <ul className="space-y-3">
          {bookings.map((b) => {
            const bal = balances.get(b.id)
            const items = instalments.filter((i) => i.booking_id === b.id)
            return (
              <li key={b.id} className="rounded-xl border bg-card">
                <div className="flex flex-col gap-3 p-4 sm:flex-row sm:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-semibold">{b.vendor_name}</h2>
                      <StatusPill tone={b.status === "confirmed" || b.status === "completed" ? "success" : b.status === "cancelled" ? "danger" : "warning"}>
                        {BOOKING_STATUS_LABELS[b.status]}
                      </StatusPill>
                    </div>
                    <p className="text-sm">{b.title}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {catName.get(b.category_id) ?? "—"}
                      {b.event_id ? ` · ${eventName.get(b.event_id) ?? ""}` : ""}
                      {b.service_date ? ` · ${formatDate(b.service_date)}` : ""}
                      {b.vendor_phone ? ` · ${b.vendor_phone}` : ""}
                    </p>
                  </div>
                  <dl className="grid grid-cols-3 gap-4 text-right text-xs">
                    <div>
                      <dt className="text-muted-foreground">Agreed</dt>
                      <dd className="text-sm font-semibold"><MoneyText value={b.agreed_amount} /></dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Paid</dt>
                      <dd className="text-sm font-semibold"><MoneyText value={bal?.net_paid ?? 0} /></dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Balance</dt>
                      <dd className="text-sm font-semibold"><MoneyText value={bal?.balance ?? 0} /></dd>
                    </div>
                  </dl>
                </div>

                {items.length > 0 ? (
                  <div className="border-t px-4 py-3">
                    <p className="mb-2 text-xs font-medium text-muted-foreground">Payment schedule</p>
                    <ul className="space-y-1 text-sm">
                      {items.map((i) => (
                        <li key={i.instalment_id} className="flex flex-wrap items-center justify-between gap-2">
                          <span>
                            {i.label} <span className="text-xs text-muted-foreground">({INSTALMENT_KIND_LABELS[i.kind]}{i.due_date ? `, due ${formatDate(i.due_date)}` : ""})</span>
                          </span>
                          <span className="flex items-center gap-2">
                            <MoneyText value={i.amount} />
                            <StatusPill tone={paymentStatusTone(i.payment_status ?? "unpaid")}>{PAYMENT_STATUS_LABELS[i.payment_status ?? "unpaid"] ?? i.payment_status}</StatusPill>
                            {access.canEdit && toPaisa(i.allocated_paid) === 0n ? (
                              <ActionForm action={deleteInstalment} confirmMessage="Remove this instalment from the schedule?">
                                <input type="hidden" name="weddingId" value={weddingId} />
                                <input type="hidden" name="id" value={i.instalment_id} />
                                <SubmitButton variant="ghost" size="xs"><Trash2 /><span className="sr-only">Remove instalment</span></SubmitButton>
                              </ActionForm>
                            ) : null}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {access.canEdit ? (
                  <div className="flex flex-wrap items-start gap-2 border-t px-4 py-2">
                    <details className="flex-1">
                      <summary className="inline-flex cursor-pointer list-none rounded-md px-2 py-1 text-sm font-medium text-primary hover:bg-muted">Edit</summary>
                      <ActionForm action={updateBooking} resetOnSuccess={false} className="mt-3 grid gap-3 pb-2 sm:grid-cols-2">
                        <input type="hidden" name="weddingId" value={weddingId} />
                        <input type="hidden" name="id" value={b.id} />
                        <Field label="Status" name="status" htmlFor={`st-${b.id}`}>
                          <NativeSelect name="status" id={`st-${b.id}`} defaultValue={b.status}>
                            {Object.entries(BOOKING_STATUS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                          </NativeSelect>
                        </Field>
                        <Field label="Agreed amount" name="agreedAmount" htmlFor={`ag-${b.id}`}>
                          <MoneyInput name="agreedAmount" id={`ag-${b.id}`} defaultValue={paisaToInput(toPaisa(b.agreed_amount))} />
                        </Field>
                        <Field label="Service date" name="serviceDate" htmlFor={`sd-${b.id}`}>
                          <TextInput name="serviceDate" id={`sd-${b.id}`} type="date" defaultValue={b.service_date ?? ""} />
                        </Field>
                        <Field label="Notes" name="notes" htmlFor={`nt-${b.id}`}>
                          <TextInput name="notes" id={`nt-${b.id}`} defaultValue={b.notes ?? ""} />
                        </Field>
                        <SubmitButton className="self-start">Save booking</SubmitButton>
                      </ActionForm>
                    </details>
                    <details className="flex-1">
                      <summary className="inline-flex cursor-pointer list-none rounded-md px-2 py-1 text-sm font-medium text-primary hover:bg-muted">Add instalment</summary>
                      <ActionForm action={addInstalment} className="mt-3 grid gap-3 pb-2 sm:grid-cols-2">
                        <input type="hidden" name="weddingId" value={weddingId} />
                        <input type="hidden" name="bookingId" value={b.id} />
                        <Field label="Label" name="label" htmlFor={`il-${b.id}`}>
                          <TextInput name="label" id={`il-${b.id}`} placeholder="e.g. Second instalment" />
                        </Field>
                        <Field label="Type" name="kind" htmlFor={`ik-${b.id}`}>
                          <NativeSelect name="kind" id={`ik-${b.id}`} defaultValue="instalment">
                            {Object.entries(INSTALMENT_KIND_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                          </NativeSelect>
                        </Field>
                        <Field label="Amount" name="amount" htmlFor={`ia-${b.id}`}>
                          <MoneyInput name="amount" id={`ia-${b.id}`} />
                        </Field>
                        <Field label="Due date" name="dueDate" htmlFor={`id-${b.id}`}>
                          <TextInput name="dueDate" id={`id-${b.id}`} type="date" />
                        </Field>
                        <SubmitButton className="self-start">Add to schedule</SubmitButton>
                      </ActionForm>
                    </details>
                    {toPaisa(bal?.net_paid ?? 0) === 0n ? (
                      <ActionForm action={deleteBooking} confirmMessage={`Delete the booking with ${b.vendor_name}?`}>
                        <input type="hidden" name="weddingId" value={weddingId} />
                        <input type="hidden" name="id" value={b.id} />
                        <SubmitButton variant="destructive" size="sm"><Trash2 /> Delete</SubmitButton>
                      </ActionForm>
                    ) : null}
                  </div>
                ) : null}
              </li>
            )
          })}
        </ul>
      )}

      {access.canEdit ? (
        <Section title="Add a booking" className="mt-6">
          <ActionForm action={createBooking} className="grid gap-4 sm:grid-cols-2">
            <input type="hidden" name="weddingId" value={weddingId} />
            <Field label="Vendor name" name="vendorName">
              <TextInput name="vendorName" maxLength={160} placeholder="e.g. Royal Palm Marquee" />
            </Field>
            <Field label="Vendor phone (optional)" name="vendorPhone">
              <TextInput name="vendorPhone" type="tel" placeholder="0300 1234567" />
            </Field>
            <Field label="Service" name="title">
              <TextInput name="title" maxLength={160} placeholder="e.g. Baraat hall booking, 400 guests" />
            </Field>
            <Field label="Budget category" name="categoryId">
              <NativeSelect name="categoryId" defaultValue="">
                <option value="" disabled>Select a category</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </NativeSelect>
            </Field>
            <Field label="Event (optional)" name="eventId">
              <NativeSelect name="eventId" defaultValue="">
                <option value="">Whole wedding</option>
                {events.map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}
              </NativeSelect>
            </Field>
            <Field label="Status" name="status">
              <NativeSelect name="status" defaultValue="confirmed">
                {Object.entries(BOOKING_STATUS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </NativeSelect>
            </Field>
            <Field label="Agreed amount" name="agreedAmount">
              <MoneyInput name="agreedAmount" placeholder="3 lakh" />
            </Field>
            <Field label="Service date" name="serviceDate">
              <TextInput name="serviceDate" type="date" />
            </Field>
            <div className="rounded-lg border bg-muted/40 p-3 sm:col-span-2">
              <p className="mb-3 text-sm font-medium">Deposit (optional)</p>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Deposit amount" name="depositAmount">
                  <MoneyInput name="depositAmount" />
                </Field>
                <Field label="Deposit due" name="depositDueDate">
                  <TextInput name="depositDueDate" type="date" />
                </Field>
                <Field label="Paid by" name="depositMethod">
                  <NativeSelect name="depositMethod" defaultValue="cash">
                    {Object.entries(PAYMENT_METHOD_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </NativeSelect>
                </Field>
              </div>
              <CheckboxField name="depositPaid" label="The deposit has already been paid" className="mt-3" />
            </div>
            <Field label="Notes" name="notes" className="sm:col-span-2">
              <TextArea name="notes" maxLength={4000} />
            </Field>
            <SubmitButton className="self-start">Add booking</SubmitButton>
          </ActionForm>
        </Section>
      ) : null}
    </>
  )
}

export default function BookingsPage(props: PageProps<"/w/[weddingId]/bookings">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Bookings params={props.params} />
    </Suspense>
  )
}
