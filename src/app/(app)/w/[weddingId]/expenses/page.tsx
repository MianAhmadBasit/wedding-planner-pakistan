import Link from "next/link"
import { Suspense } from "react"
import { Trash2 } from "lucide-react"

import { ActionForm, Field, SubmitButton } from "@/components/app/action-form"
import { CheckboxField, MoneyInput, NativeSelect, TextArea, TextInput } from "@/components/app/inputs"
import { EmptyState, MoneyText, PageHeader, PageSkeleton, Section, StatusPill, paymentStatusTone } from "@/components/app/display"
import { Button } from "@/components/ui/button"
import { createExpense, deleteExpense, setExpenseCancelled, updateExpense } from "@/features/finance/actions"
import { getBudgetCategories, getEvents } from "@/features/weddings/queries"
import { requireWeddingPage } from "@/lib/authz"
import { formatDate, todayInTz } from "@/lib/dates"
import { PAYMENT_METHOD_LABELS, PAYMENT_STATUS_LABELS } from "@/lib/labels"
import { paisaToInput, toPaisa } from "@/lib/money"
import { createClient } from "@/lib/supabase/server"

const PAGE_SIZE = 25

type Cat = { id: string; name: string }
type Ev = { id: string; title: string }

function ExpenseFields({
  categories,
  events,
  defaults,
  prefix,
}: {
  categories: Cat[]
  events: Ev[]
  prefix: string
  defaults: {
    title?: string
    category_id?: string
    event_id?: string | null
    vendor_name?: string | null
    amount?: number
    expense_date?: string
    due_date?: string | null
    preferred_method?: string | null
    notes?: string | null
  }
}) {
  const id = (n: string) => `${prefix}${n}`
  return (
    <>
      <Field label="What was it for?" name="title" htmlFor={id("title")}>
        <TextInput name="title" id={id("title")} defaultValue={defaults.title ?? ""} maxLength={160} placeholder="e.g. Mehndi dholak players" />
      </Field>
      <Field label="Amount" name="amount" htmlFor={id("amount")}>
        <MoneyInput name="amount" id={id("amount")} defaultValue={defaults.amount !== undefined ? paisaToInput(toPaisa(defaults.amount)) : ""} />
      </Field>
      <Field label="Budget category" name="categoryId" htmlFor={id("categoryId")}>
        <NativeSelect name="categoryId" id={id("categoryId")} defaultValue={defaults.category_id ?? ""}>
          <option value="" disabled>Select a category</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </NativeSelect>
      </Field>
      <Field label="Event (optional)" name="eventId" htmlFor={id("eventId")}>
        <NativeSelect name="eventId" id={id("eventId")} defaultValue={defaults.event_id ?? ""}>
          <option value="">Whole wedding</option>
          {events.map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}
        </NativeSelect>
      </Field>
      <Field label="Vendor / paid to (optional)" name="vendorName" htmlFor={id("vendorName")}>
        <TextInput name="vendorName" id={id("vendorName")} defaultValue={defaults.vendor_name ?? ""} maxLength={160} />
      </Field>
      <Field label="Payment method" name="preferredMethod" htmlFor={id("preferredMethod")}>
        <NativeSelect name="preferredMethod" id={id("preferredMethod")} defaultValue={defaults.preferred_method ?? ""}>
          <option value="">Not set</option>
          {Object.entries(PAYMENT_METHOD_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </NativeSelect>
      </Field>
      <Field label="Expense date" name="expenseDate" htmlFor={id("expenseDate")}>
        <TextInput name="expenseDate" id={id("expenseDate")} type="date" defaultValue={defaults.expense_date} />
      </Field>
      <Field label="Due date (if not yet paid)" name="dueDate" htmlFor={id("dueDate")}>
        <TextInput name="dueDate" id={id("dueDate")} type="date" defaultValue={defaults.due_date ?? ""} />
      </Field>
      <Field label="Notes" name="notes" htmlFor={id("notes")} className="sm:col-span-2">
        <TextArea name="notes" id={id("notes")} defaultValue={defaults.notes ?? ""} maxLength={4000} />
      </Field>
    </>
  )
}

async function Expenses({
  params,
  searchParams,
}: {
  params: Promise<{ weddingId: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const { weddingId } = await params
  const sp = await searchParams
  const access = await requireWeddingPage(weddingId)
  const page = Math.max(1, Number(Array.isArray(sp.page) ? sp.page[0] : sp.page) || 1)
  const supabase = await createClient()

  const [categories, events, expensesRes] = await Promise.all([
    getBudgetCategories(weddingId),
    getEvents(weddingId),
    supabase
      .from("expenses")
      .select("*", { count: "exact" })
      .eq("wedding_id", weddingId)
      .order("expense_date", { ascending: false })
      .order("created_at", { ascending: false })
      .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1),
  ])
  const expenses = expensesRes.data ?? []
  const total = expensesRes.count ?? 0
  const ids = expenses.map((e) => e.id)
  const { data: balances } = ids.length
    ? await supabase.from("expense_balances").select("expense_id, net_paid, balance, payment_status").in("expense_id", ids)
    : { data: [] }
  const bal = new Map((balances ?? []).map((b) => [b.expense_id, b]))
  const catName = new Map(categories.map((c) => [c.id, c.name]))
  const eventName = new Map(events.map((e) => [e.id, e.title]))
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <>
      <PageHeader title="Expenses" description="Actual costs you have incurred — paid now or due later." />

      {expenses.length === 0 ? (
        <EmptyState title="No expenses yet" description="Record costs as they happen, such as outfits, gifts or one-off payments." />
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="w-full min-w-[820px] text-sm">
            <caption className="sr-only">Expenses</caption>
            <thead className="bg-muted/60 text-left text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">Expense</th>
                <th scope="col" className="px-3 py-2 font-medium">Category / event</th>
                <th scope="col" className="px-3 py-2 font-medium">Date</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">Amount</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">Balance</th>
                <th scope="col" className="px-3 py-2 font-medium">Status</th>
                {access.canEdit ? <th scope="col" className="px-3 py-2 font-medium"><span className="sr-only">Actions</span></th> : null}
              </tr>
            </thead>
            <tbody className="divide-y">
              {expenses.map((e) => {
                const b = bal.get(e.id)
                const status = b?.payment_status ?? "unpaid"
                const paid = toPaisa(b?.net_paid ?? 0)
                return (
                  <tr key={e.id} className={e.cancelled_at ? "text-muted-foreground line-through decoration-1" : undefined}>
                    <td className="px-3 py-2 align-top">
                      <p className="font-medium">{e.title}</p>
                      {e.vendor_name ? <p className="text-xs text-muted-foreground">{e.vendor_name}</p> : null}
                    </td>
                    <td className="px-3 py-2 align-top text-xs">
                      {catName.get(e.category_id) ?? "—"}
                      {e.event_id ? <><br />{eventName.get(e.event_id)}</> : null}
                    </td>
                    <td className="px-3 py-2 align-top text-xs">
                      {formatDate(e.expense_date)}
                      {e.due_date ? <><br />Due {formatDate(e.due_date)}</> : null}
                    </td>
                    <td className="px-3 py-2 text-right align-top font-medium"><MoneyText value={e.amount} /></td>
                    <td className="px-3 py-2 text-right align-top"><MoneyText value={b?.balance ?? e.amount} /></td>
                    <td className="px-3 py-2 align-top no-underline">
                      <StatusPill tone={paymentStatusTone(status)}>{PAYMENT_STATUS_LABELS[status] ?? status}</StatusPill>
                    </td>
                    {access.canEdit ? (
                      <td className="px-3 py-2 align-top">
                        <div className="flex flex-wrap justify-end gap-1">
                          {!e.cancelled_at && toPaisa(b?.balance ?? 0) > 0n ? (
                            <Button asChild variant="outline" size="xs">
                              <Link href={`/w/${weddingId}/payments?target=expense:${e.id}`}>Pay</Link>
                            </Button>
                          ) : null}
                          <details className="relative">
                            <summary className="inline-flex h-6 cursor-pointer list-none items-center rounded-md px-2 text-xs font-medium text-primary hover:bg-muted">Edit</summary>
                            <div className="absolute right-0 z-20 mt-1 w-[min(36rem,90vw)] rounded-xl border bg-card p-4 shadow-lg">
                              <ActionForm action={updateExpense} resetOnSuccess={false} className="grid gap-3 sm:grid-cols-2">
                                <input type="hidden" name="weddingId" value={weddingId} />
                                <input type="hidden" name="id" value={e.id} />
                                <ExpenseFields categories={categories} events={events} defaults={e} prefix={`e-${e.id}-`} />
                                <SubmitButton className="self-start">Save expense</SubmitButton>
                              </ActionForm>
                              <div className="mt-3 flex gap-2 border-t pt-3">
                                <ActionForm action={setExpenseCancelled}>
                                  <input type="hidden" name="weddingId" value={weddingId} />
                                  <input type="hidden" name="id" value={e.id} />
                                  <input type="hidden" name="cancel" value={e.cancelled_at ? "false" : "true"} />
                                  <SubmitButton variant="outline" size="sm">{e.cancelled_at ? "Restore" : "Mark cancelled"}</SubmitButton>
                                </ActionForm>
                                {paid === 0n ? (
                                  <ActionForm action={deleteExpense} confirmMessage={`Delete “${e.title}”?`}>
                                    <input type="hidden" name="weddingId" value={weddingId} />
                                    <input type="hidden" name="id" value={e.id} />
                                    <SubmitButton variant="destructive" size="sm"><Trash2 /> Delete</SubmitButton>
                                  </ActionForm>
                                ) : (
                                  <p className="text-xs text-muted-foreground">Has payments — cancel them first to delete.</p>
                                )}
                              </div>
                            </div>
                          </details>
                        </div>
                      </td>
                    ) : null}
                  </tr>
                )
              })}
            </tbody>
          </table>
          {pages > 1 ? (
            <nav className="flex items-center justify-between border-t px-3 py-2 text-sm" aria-label="Pagination">
              <span className="text-muted-foreground">Page {page} of {pages} · {total} expenses</span>
              <span className="flex gap-2">
                {page > 1 ? <Button asChild variant="outline" size="sm"><Link href={`?page=${page - 1}`}>Previous</Link></Button> : null}
                {page < pages ? <Button asChild variant="outline" size="sm"><Link href={`?page=${page + 1}`}>Next</Link></Button> : null}
              </span>
            </nav>
          ) : null}
        </div>
      )}

      {access.canEdit ? (
        <Section title="Add an expense" className="mt-6">
          <ActionForm action={createExpense} className="grid gap-4 sm:grid-cols-2">
            <input type="hidden" name="weddingId" value={weddingId} />
            <ExpenseFields categories={categories} events={events} defaults={{ expense_date: todayInTz(access.user.timezone) }} prefix="new-" />
            <CheckboxField name="paidNow" label="Already paid in full (records a payment too)" className="sm:col-span-2" />
            <SubmitButton className="self-start">Add expense</SubmitButton>
          </ActionForm>
        </Section>
      ) : null}
    </>
  )
}

export default function ExpensesPage(props: PageProps<"/w/[weddingId]/expenses">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Expenses params={props.params} searchParams={props.searchParams} />
    </Suspense>
  )
}
