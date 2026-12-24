import { Suspense } from "react"
import { Download } from "lucide-react"

import { HealthBadge, MoneyText, PageHeader, PageSkeleton, Section } from "@/components/app/display"
import { Button } from "@/components/ui/button"
import { getCategorySummary, getEventSummary, getFinancialSummary } from "@/features/weddings/queries"
import { messages } from "@/i18n/messages"
import { requireWeddingPage } from "@/lib/authz"
import { formatDate } from "@/lib/dates"
import { BOOKING_STATUS_LABELS } from "@/lib/labels"
import { toPaisa } from "@/lib/money"
import { createClient } from "@/lib/supabase/server"

function CsvLink({ weddingId, type, children }: { weddingId: string; type: string; children: React.ReactNode }) {
  return (
    <Button asChild variant="outline" size="sm">
      <a href={`/w/${weddingId}/reports/csv?type=${type}`} download>
        <Download /> {children}
      </a>
    </Button>
  )
}

async function Reports({ params }: { params: Promise<{ weddingId: string }> }) {
  const { weddingId } = await params
  await requireWeddingPage(weddingId)
  const supabase = await createClient()
  const [summary, categories, events, bookingsRes] = await Promise.all([
    getFinancialSummary(weddingId),
    getCategorySummary(weddingId),
    getEventSummary(weddingId),
    supabase.from("booking_balances").select("*").eq("wedding_id", weddingId).order("vendor_name"),
  ])
  if (!summary) return null
  const bookings = bookingsRes.data ?? []
  const m = messages.metrics
  const rows: [string, number | null, string][] = [
    [m.budget.label, summary.total_budget, m.budget.help],
    [m.estimate.label, summary.estimated_total, m.estimate.help],
    [m.planned.label, summary.planned_total, m.planned.help],
    [m.committed.label, summary.committed_total, m.committed.help],
    [m.actual.label, summary.actual_expense_total, m.actual.help],
    [m.paid.label, summary.paid_total, m.paid.help],
    [m.outstanding.label, summary.outstanding_total, m.outstanding.help],
    [m.projected.label, summary.projected_total, m.projected.help],
    [m.remaining.label, summary.remaining_budget, m.remaining.help],
  ]

  return (
    <>
      <PageHeader
        title="Reports"
        description="All figures are calculated by the database from your records."
        actions={<HealthBadge health={summary.health} className="text-sm" />}
      />

      <div className="space-y-6">
        <Section title="Budget summary" actions={<CsvLink weddingId={weddingId} type="summary">CSV</CsvLink>}>
          <table className="w-full text-sm">
            <caption className="sr-only">Budget summary</caption>
            <tbody className="divide-y">
              {rows.map(([label, value, help]) => (
                <tr key={label}>
                  <th scope="row" className="py-2 pr-3 text-left font-medium">
                    {label}
                    <span className="block text-xs font-normal text-muted-foreground">{help}</span>
                  </th>
                  <td className="py-2 text-right font-semibold"><MoneyText value={value} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>

        <Section title="Planned vs actual by category" actions={<CsvLink weddingId={weddingId} type="categories">CSV</CsvLink>}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <caption className="sr-only">Category report</caption>
              <thead className="text-left text-xs text-muted-foreground">
                <tr className="border-b">
                  <th scope="col" className="py-2 pr-3 font-medium">Category</th>
                  {["Estimated", "Planned", "Booked", "Spent", "Paid", "Outstanding", "Variance"].map((h) => (
                    <th key={h} scope="col" className="px-3 py-2 text-right font-medium">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y">
                {categories.map((c) => {
                  const variance = toPaisa(c.planned) - (toPaisa(c.committed) + toPaisa(c.actual))
                  return (
                    <tr key={c.category_id}>
                      <th scope="row" className="py-2 pr-3 text-left font-medium">{c.name}</th>
                      <td className="px-3 py-2 text-right"><MoneyText value={c.estimated} /></td>
                      <td className="px-3 py-2 text-right"><MoneyText value={c.planned} /></td>
                      <td className="px-3 py-2 text-right"><MoneyText value={c.committed} /></td>
                      <td className="px-3 py-2 text-right"><MoneyText value={c.actual} /></td>
                      <td className="px-3 py-2 text-right"><MoneyText value={c.paid} /></td>
                      <td className="px-3 py-2 text-right"><MoneyText value={c.outstanding} /></td>
                      <td className="px-3 py-2 text-right"><MoneyText value={variance} signed /></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">Variance = planned − (booked + spent). Negative means over plan.</p>
        </Section>

        <Section title="By event" actions={<CsvLink weddingId={weddingId} type="events">CSV</CsvLink>}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-sm">
              <caption className="sr-only">Event report</caption>
              <thead className="text-left text-xs text-muted-foreground">
                <tr className="border-b">
                  <th scope="col" className="py-2 pr-3 font-medium">Event</th>
                  {["Guests", "Event budget", "Booked", "Spent", "Paid"].map((h) => (
                    <th key={h} scope="col" className="px-3 py-2 text-right font-medium">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y">
                {events.map((e) => (
                  <tr key={e.event_id ?? "none"}>
                    <th scope="row" className="py-2 pr-3 text-left font-medium">{e.title}</th>
                    <td className="px-3 py-2 text-right">{e.guest_count?.toLocaleString("en-US") ?? "—"}</td>
                    <td className="px-3 py-2 text-right"><MoneyText value={e.event_budget} /></td>
                    <td className="px-3 py-2 text-right"><MoneyText value={e.committed} /></td>
                    <td className="px-3 py-2 text-right"><MoneyText value={e.actual} /></td>
                    <td className="px-3 py-2 text-right"><MoneyText value={e.paid} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>

        <Section title="Vendor booking summary" actions={<CsvLink weddingId={weddingId} type="bookings">CSV</CsvLink>}>
          {bookings.length === 0 ? (
            <p className="text-sm text-muted-foreground">No bookings yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] text-sm">
                <caption className="sr-only">Vendor bookings</caption>
                <thead className="text-left text-xs text-muted-foreground">
                  <tr className="border-b">
                    <th scope="col" className="py-2 pr-3 font-medium">Vendor</th>
                    <th scope="col" className="px-3 py-2 font-medium">Status</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">Agreed</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">Paid</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">Balance</th>
                    <th scope="col" className="px-3 py-2 font-medium">Next due</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {bookings.map((b) => (
                    <tr key={b.booking_id}>
                      <th scope="row" className="py-2 pr-3 text-left font-medium">{b.vendor_name}<span className="block text-xs font-normal text-muted-foreground">{b.title}</span></th>
                      <td className="px-3 py-2">{BOOKING_STATUS_LABELS[b.status]}</td>
                      <td className="px-3 py-2 text-right"><MoneyText value={b.agreed_amount} /></td>
                      <td className="px-3 py-2 text-right"><MoneyText value={b.net_paid} /></td>
                      <td className="px-3 py-2 text-right"><MoneyText value={b.balance} /></td>
                      <td className="px-3 py-2">{formatDate(b.first_due)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Section>

        <div className="flex flex-wrap gap-2">
          <CsvLink weddingId={weddingId} type="payments">Download all payments (CSV)</CsvLink>
          <CsvLink weddingId={weddingId} type="expenses">Download all expenses (CSV)</CsvLink>
        </div>
      </div>
    </>
  )
}

export default function ReportsPage(props: PageProps<"/w/[weddingId]/reports">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Reports params={props.params} />
    </Suspense>
  )
}
