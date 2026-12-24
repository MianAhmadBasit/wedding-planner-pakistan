import { Suspense } from "react"

import { ActionForm, Field, SubmitButton } from "@/components/app/action-form"
import { MoneyInput, NativeSelect, TextInput } from "@/components/app/inputs"
import { EmptyState, MoneyText, PageHeader, PageSkeleton, Section, StatCard, StatusPill, paymentStatusTone } from "@/components/app/display"
import { cancelPayment, recordPayment } from "@/features/finance/actions"
import { getFinancialSummary, getPaymentsDue } from "@/features/weddings/queries"
import { messages } from "@/i18n/messages"
import { requireWeddingPage } from "@/lib/authz"
import { formatDate, todayInTz } from "@/lib/dates"
import { PAYEE_TYPE_LABELS, PAYMENT_METHOD_LABELS, PAYMENT_STATUS_LABELS } from "@/lib/labels"
import { formatPKR, toPaisa } from "@/lib/money"
import { createClient } from "@/lib/supabase/server"

async function Payments({
  params,
  searchParams,
}: {
  params: Promise<{ weddingId: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const { weddingId } = await params
  const sp = await searchParams
  const access = await requireWeddingPage(weddingId)
  const supabase = await createClient()
  const preselect = typeof sp.target === "string" ? sp.target : ""

  const [summary, due, bookingsRes, expensesRes, paymentsRes] = await Promise.all([
    getFinancialSummary(weddingId),
    getPaymentsDue(weddingId, 90),
    supabase.from("booking_balances").select("booking_id, vendor_name, title, status, agreed_amount, net_paid, balance").eq("wedding_id", weddingId),
    supabase.from("expense_balances").select("expense_id, title, amount, net_paid, balance, cancelled_at").eq("wedding_id", weddingId),
    supabase
      .from("payments")
      .select("id, booking_id, expense_id, direction, amount, payment_date, method, payee_type, payee_name, reference, status, notes")
      .eq("wedding_id", weddingId)
      .order("payment_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(100),
  ])
  const bookings = bookingsRes.data ?? []
  const expenses = expensesRes.data ?? []
  const payments = paymentsRes.data ?? []
  const label = new Map<string, string>([
    ...bookings.map((b) => [`booking:${b.booking_id}`, `${b.vendor_name} — ${b.title}`] as [string, string]),
    ...expenses.map((e) => [`expense:${e.expense_id}`, e.title] as [string, string]),
  ])

  const payable = [
    ...bookings
      .filter((b) => (b.status === "confirmed" || b.status === "completed") && toPaisa(b.balance ?? 0) > 0n)
      .map((b) => ({ value: `booking:${b.booking_id}`, text: `Booking: ${b.vendor_name} — ${b.title} (balance ${formatPKR(toPaisa(b.balance ?? 0))})` })),
    ...expenses
      .filter((e) => !e.cancelled_at && toPaisa(e.balance ?? 0) > 0n)
      .map((e) => ({ value: `expense:${e.expense_id}`, text: `Expense: ${e.title} (balance ${formatPKR(toPaisa(e.balance ?? 0))})` })),
  ]
  const refundable = [
    ...bookings.filter((b) => toPaisa(b.net_paid ?? 0) > 0n).map((b) => ({ value: `booking:${b.booking_id}`, text: `Booking: ${b.vendor_name} (paid ${formatPKR(toPaisa(b.net_paid ?? 0))})` })),
    ...expenses.filter((e) => toPaisa(e.net_paid ?? 0) > 0n).map((e) => ({ value: `expense:${e.expense_id}`, text: `Expense: ${e.title} (paid ${formatPKR(toPaisa(e.net_paid ?? 0))})` })),
  ]

  return (
    <>
      <PageHeader title="Payments" description="Money actually paid to vendors and others. Refunds are recorded separately; payments are cancelled, never deleted." />

      {summary ? (
        <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard label={messages.metrics.committed.label} value={<MoneyText value={summary.committed_total} />} />
          <StatCard label={messages.metrics.actual.label} value={<MoneyText value={summary.actual_expense_total} />} />
          <StatCard label={messages.metrics.paid.label} value={<MoneyText value={summary.paid_total} />} help={messages.metrics.paid.help} emphasis />
          <StatCard label={messages.metrics.outstanding.label} value={<MoneyText value={summary.outstanding_total} />} help={messages.metrics.outstanding.help} />
        </div>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-2">
        {access.canEdit ? (
          <Section title="Record a payment">
            {payable.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nothing is waiting for payment. Add a confirmed booking or an expense first.</p>
            ) : (
              <ActionForm action={recordPayment} className="grid gap-3 sm:grid-cols-2">
                <input type="hidden" name="weddingId" value={weddingId} />
                <input type="hidden" name="direction" value="payment" />
                <Field label="Paying for" name="target" className="sm:col-span-2" htmlFor="pay-target">
                  <NativeSelect name="target" id="pay-target" defaultValue={payable.some((p) => p.value === preselect) ? preselect : ""}>
                    <option value="" disabled>Select a booking or expense</option>
                    {payable.map((p) => <option key={p.value} value={p.value}>{p.text}</option>)}
                  </NativeSelect>
                </Field>
                <Field label="Amount" name="amount" htmlFor="pay-amount" hint="Partial payments are fine.">
                  <MoneyInput name="amount" id="pay-amount" />
                </Field>
                <Field label="Date paid" name="paymentDate" htmlFor="pay-date">
                  <TextInput name="paymentDate" id="pay-date" type="date" defaultValue={todayInTz(access.user.timezone)} />
                </Field>
                <Field label="Method" name="method" htmlFor="pay-method">
                  <NativeSelect name="method" id="pay-method" defaultValue="cash">
                    {Object.entries(PAYMENT_METHOD_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </NativeSelect>
                </Field>
                <Field label="Paid to" name="payeeType" htmlFor="pay-payee">
                  <NativeSelect name="payeeType" id="pay-payee" defaultValue="vendor">
                    {Object.entries(PAYEE_TYPE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </NativeSelect>
                </Field>
                <Field label="Reference (optional)" name="reference" htmlFor="pay-ref">
                  <TextInput name="reference" id="pay-ref" maxLength={120} placeholder="Receipt or transfer ID" />
                </Field>
                <Field label="Notes (optional)" name="notes" htmlFor="pay-notes">
                  <TextInput name="notes" id="pay-notes" maxLength={2000} />
                </Field>
                <SubmitButton className="self-start">Record payment</SubmitButton>
              </ActionForm>
            )}
          </Section>
        ) : null}

        <Section title="Due in the next 90 days">
          {due.length === 0 ? (
            <p className="text-sm text-muted-foreground">No upcoming amounts with due dates.</p>
          ) : (
            <ul className="divide-y text-sm">
              {due.map((d) => (
                <li key={d.source_id} className="flex items-center justify-between gap-2 py-2">
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{d.title}</span>
                    <span className="text-xs text-muted-foreground">Due {formatDate(d.due_date)}</span>
                  </span>
                  <span className="text-right">
                    <MoneyText value={d.remaining} className="font-medium" />
                    <span className="block">
                      <StatusPill tone={paymentStatusTone(d.payment_status)}>{PAYMENT_STATUS_LABELS[d.payment_status] ?? d.payment_status}</StatusPill>
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>

      <Section title="Payment history" className="mt-6">
        {payments.length === 0 ? (
          <EmptyState title="No payments yet" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <caption className="sr-only">Payment history</caption>
              <thead className="text-left text-xs text-muted-foreground">
                <tr className="border-b">
                  <th scope="col" className="py-2 pr-3 font-medium">Date</th>
                  <th scope="col" className="px-3 py-2 font-medium">For</th>
                  <th scope="col" className="px-3 py-2 font-medium">Method</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">Amount</th>
                  <th scope="col" className="px-3 py-2 font-medium">Status</th>
                  {access.canEdit ? <th scope="col" className="px-3 py-2"><span className="sr-only">Actions</span></th> : null}
                </tr>
              </thead>
              <tbody className="divide-y">
                {payments.map((p) => {
                  const key = p.booking_id ? `booking:${p.booking_id}` : `expense:${p.expense_id}`
                  const cancelled = p.status === "cancelled"
                  return (
                    <tr key={p.id} className={cancelled ? "text-muted-foreground" : undefined}>
                      <td className="py-2 pr-3">{formatDate(p.payment_date)}</td>
                      <td className="px-3 py-2">
                        {label.get(key) ?? "—"}
                        {p.reference ? <span className="block text-xs text-muted-foreground">Ref {p.reference}</span> : null}
                      </td>
                      <td className="px-3 py-2 text-xs">{PAYMENT_METHOD_LABELS[p.method]} · {PAYEE_TYPE_LABELS[p.payee_type]}</td>
                      <td className="px-3 py-2 text-right font-medium">
                        {p.direction === "refund" ? "−" : ""}<MoneyText value={p.amount} />
                      </td>
                      <td className="px-3 py-2">
                        {cancelled ? <StatusPill>Cancelled</StatusPill> : p.direction === "refund" ? <StatusPill tone="warning">Refund</StatusPill> : <StatusPill tone="success">Paid</StatusPill>}
                      </td>
                      {access.canEdit ? (
                        <td className="px-3 py-2 text-right">
                          {!cancelled ? (
                            <ActionForm action={cancelPayment} confirmMessage="Cancel this payment? It will stay in the history marked as cancelled.">
                              <input type="hidden" name="weddingId" value={weddingId} />
                              <input type="hidden" name="id" value={p.id} />
                              <SubmitButton variant="ghost" size="xs">Cancel</SubmitButton>
                            </ActionForm>
                          ) : null}
                        </td>
                      ) : null}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      {access.canEdit && refundable.length > 0 ? (
        <Section title="Record a refund" className="mt-6" description="Use this when a vendor returns money to you.">
          <ActionForm action={recordPayment} className="grid gap-3 sm:grid-cols-3">
            <input type="hidden" name="weddingId" value={weddingId} />
            <input type="hidden" name="direction" value="refund" />
            <input type="hidden" name="payeeType" value="vendor" />
            <Field label="Refund from" name="target" htmlFor="ref-target" className="sm:col-span-3">
              <NativeSelect name="target" id="ref-target" defaultValue="">
                <option value="" disabled>Select</option>
                {refundable.map((p) => <option key={p.value} value={p.value}>{p.text}</option>)}
              </NativeSelect>
            </Field>
            <Field label="Amount" name="amount" htmlFor="ref-amount">
              <MoneyInput name="amount" id="ref-amount" />
            </Field>
            <Field label="Date" name="paymentDate" htmlFor="ref-date">
              <TextInput name="paymentDate" id="ref-date" type="date" defaultValue={todayInTz(access.user.timezone)} />
            </Field>
            <Field label="Method" name="method" htmlFor="ref-method">
              <NativeSelect name="method" id="ref-method" defaultValue="cash">
                {Object.entries(PAYMENT_METHOD_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </NativeSelect>
            </Field>
            <SubmitButton variant="outline" className="self-start">Record refund</SubmitButton>
          </ActionForm>
        </Section>
      ) : null}
    </>
  )
}

export default function PaymentsPage(props: PageProps<"/w/[weddingId]/payments">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Payments params={props.params} searchParams={props.searchParams} />
    </Suspense>
  )
}
