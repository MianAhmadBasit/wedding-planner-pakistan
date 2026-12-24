import Link from "next/link"
import { Suspense } from "react"
import { ArrowRight, CalendarDays, MapPin, Users } from "lucide-react"

import { CategoryChart } from "@/components/app/charts"
import {
  EmptyState,
  HealthBadge,
  MoneyText,
  PageSkeleton,
  Section,
  StatCard,
  StatusPill,
  paymentStatusTone,
} from "@/components/app/display"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import {
  getCategorySummary,
  getEventSummary,
  getFinancialSummary,
  getPaymentsDue,
  getRecentActivity,
  getWedding,
} from "@/features/weddings/queries"
import { messages } from "@/i18n/messages"
import { requireWeddingPage } from "@/lib/authz"
import { daysUntil, formatDate, formatDateTime, formatMonthYear } from "@/lib/dates"
import { EVENT_STATUS_LABELS, PAYMENT_STATUS_LABELS, TASK_PRIORITY_LABELS } from "@/lib/labels"
import { PAISA_PER_RUPEE, percentOf, toPaisa } from "@/lib/money"
import { createClient } from "@/lib/supabase/server"

const m = messages.metrics

async function Overview({ params }: { params: Promise<{ weddingId: string }> }) {
  const { weddingId } = await params
  const access = await requireWeddingPage(weddingId)
  const tz = access.user.timezone
  const supabase = await createClient()

  const [wedding, summary, categories, events, due, activity, tasksRes] = await Promise.all([
    getWedding(weddingId),
    getFinancialSummary(weddingId),
    getCategorySummary(weddingId),
    getEventSummary(weddingId),
    getPaymentsDue(weddingId, 30),
    getRecentActivity(weddingId, 6),
    supabase
      .from("wedding_tasks")
      .select("id, title, due_date, priority, status")
      .eq("wedding_id", weddingId)
      .neq("status", "done")
      .order("due_date", { ascending: true, nullsFirst: false })
      .limit(5),
  ])
  if (!wedding || !summary) return <EmptyState title="Wedding not found" />
  const tasks = tasksRes.data ?? []

  const budget = toPaisa(summary.total_budget)
  const projected = toPaisa(summary.projected_total)
  const usedPct = percentOf(projected, budget)
  const remaining = toPaisa(summary.remaining_budget)
  const base = `/w/${weddingId}`
  const days = wedding.wedding_date ? daysUntil(wedding.wedding_date, tz) : null

  const chartData = categories
    .filter((c) => c.planned > 0 || c.committed + c.actual > 0)
    .map((c) => ({
      name: c.name.split(/[ /,]/)[0],
      planned: Number(toPaisa(c.planned) / PAISA_PER_RUPEE),
      spent: Number((toPaisa(c.committed) + toPaisa(c.actual)) / PAISA_PER_RUPEE),
    }))

  // Suggested next steps from real data.
  const steps: { label: string; href: string }[] = []
  if (summary.estimated_total === null) steps.push({ label: "Run the budget calculator for an indicative estimate", href: `${base}/budget/calculator` })
  if (toPaisa(summary.planned_total) === 0n) steps.push({ label: "Allocate your budget across categories", href: `${base}/budget` })
  if (events.filter((e) => e.event_id).length === 0) steps.push({ label: "Add your wedding events", href: `${base}/events` })
  if (toPaisa(summary.committed_total) === 0n) steps.push({ label: "Record your first confirmed booking", href: `${base}/bookings` })
  if (due.some((d) => d.payment_status === "overdue")) steps.push({ label: "Pay or reschedule overdue amounts", href: `${base}/payments` })
  if (summary.health === "over_budget") steps.push({ label: "You're over budget — review the calculator's alternatives", href: `${base}/budget/calculator` })

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{wedding.title}</h1>
          <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <CalendarDays className="size-4" aria-hidden />
              {wedding.wedding_date
                ? wedding.date_is_approximate
                  ? `Around ${formatMonthYear(wedding.wedding_date)}`
                  : formatDate(wedding.wedding_date)
                : "Date not set"}
              {days !== null && days >= 0 ? ` · ${days} days to go` : null}
            </span>
            <span className="flex items-center gap-1.5">
              <MapPin className="size-4" aria-hidden />
              {wedding.custom_city_name ?? wedding.city?.name ?? "City not set"}
            </span>
            <span className="flex items-center gap-1.5">
              <Users className="size-4" aria-hidden />
              {wedding.guest_count.toLocaleString("en-US")} guests
            </span>
          </div>
        </div>
        <HealthBadge health={summary.health} className="self-start text-sm" />
      </div>

      {!access.canEdit ? (
        <p className="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">You have view-only access to this wedding.</p>
      ) : null}

      <div className="rounded-xl border bg-card p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
          <span>
            Projected spend <MoneyText value={projected} className="font-semibold" /> of <MoneyText value={budget} className="font-semibold" />
          </span>
          <span className="text-muted-foreground">
            {remaining >= 0n ? (
              <>
                <MoneyText value={remaining} /> left
              </>
            ) : (
              <span className="font-medium text-destructive">
                Over by <MoneyText value={-remaining} />
              </span>
            )}
          </span>
        </div>
        <Progress value={Math.min(100, usedPct)} className="mt-3" aria-label={`${usedPct}% of budget projected`} />
        <p className="mt-2 text-xs text-muted-foreground">
          {usedPct}% of your budget is projected. “Near limit” starts at {summary.near_threshold_pct}%.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label={m.budget.label} value={<MoneyText value={summary.total_budget} />} help={m.budget.help} emphasis />
        <StatCard label={m.estimate.label} value={<MoneyText value={summary.estimated_total} />} help={m.estimate.help} />
        <StatCard label={m.committed.label} value={<MoneyText value={summary.committed_total} />} help={m.committed.help} />
        <StatCard label={m.actual.label} value={<MoneyText value={summary.actual_expense_total} />} help={m.actual.help} />
        <StatCard label={m.paid.label} value={<MoneyText value={summary.paid_total} />} help={m.paid.help} />
        <StatCard label={m.outstanding.label} value={<MoneyText value={summary.outstanding_total} />} help={m.outstanding.help} />
        <StatCard label={m.planned.label} value={<MoneyText value={summary.planned_total} />} help={m.planned.help} />
        <StatCard label={m.remaining.label} value={<MoneyText value={summary.remaining_budget} />} help={m.remaining.help} />
      </div>

      {steps.length > 0 ? (
        <Section title="Suggested next steps">
          <ul className="grid gap-2 sm:grid-cols-2">
            {steps.slice(0, 4).map((s) => (
              <li key={s.label}>
                <Link href={s.href} className="flex items-center justify-between gap-2 rounded-lg border bg-white px-3 py-2.5 text-sm font-medium hover:border-primary/40 hover:bg-accent/40">
                  {s.label}
                  <ArrowRight className="size-4 shrink-0 text-primary" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-2">
        <Section title="Spending by category" description="Planned allocation versus confirmed bookings and expenses." className="xl:col-span-2">
          {chartData.length ? (
            <CategoryChart data={chartData} />
          ) : (
            <EmptyState
              title="Nothing allocated yet"
              description="Use the calculator or set amounts on the Budget page to see this chart."
              action={
                <Button asChild size="sm">
                  <Link href={`${base}/budget/calculator`}>Open calculator</Link>
                </Button>
              }
            />
          )}
        </Section>

        <Section title="Event timeline" actions={<Link className="text-sm font-medium text-primary hover:underline" href={`${base}/events`}>Manage</Link>}>
          {events.filter((e) => e.event_id).length === 0 ? (
            <p className="text-sm text-muted-foreground">No events yet.</p>
          ) : (
            <ol className="space-y-3">
              {events
                .filter((e) => e.event_id)
                .map((e) => (
                  <li key={e.event_id} className="flex items-start justify-between gap-3 border-l-2 border-secondary pl-3">
                    <div>
                      <p className="font-medium">{e.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {e.starts_at ? formatDateTime(e.starts_at, tz) : "Date not set"} · {e.guest_count.toLocaleString("en-US")} guests
                      </p>
                    </div>
                    <div className="text-right text-xs">
                      <StatusPill tone={e.status === "confirmed" ? "success" : e.status === "cancelled" ? "danger" : "neutral"}>
                        {EVENT_STATUS_LABELS[e.status]}
                      </StatusPill>
                      <p className="mt-1 text-muted-foreground">
                        Booked+spent <MoneyText value={toPaisa(e.committed) + toPaisa(e.actual)} />
                      </p>
                    </div>
                  </li>
                ))}
            </ol>
          )}
        </Section>

        <Section title="Payments due in the next 30 days" actions={<Link className="text-sm font-medium text-primary hover:underline" href={`${base}/payments`}>Payments</Link>}>
          {due.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nothing due. Add due dates to expenses or instalments to bookings to see them here.</p>
          ) : (
            <ul className="divide-y">
              {due.map((d) => (
                <li key={d.source_id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{d.title}</p>
                    <p className="text-xs text-muted-foreground">Due {formatDate(d.due_date)}</p>
                  </div>
                  <div className="text-right">
                    <MoneyText value={d.remaining} className="font-medium" />
                    <div>
                      <StatusPill tone={paymentStatusTone(d.payment_status)}>{PAYMENT_STATUS_LABELS[d.payment_status] ?? d.payment_status}</StatusPill>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="Upcoming tasks" actions={<Link className="text-sm font-medium text-primary hover:underline" href={`${base}/checklist`}>Checklist</Link>}>
          {tasks.length === 0 ? (
            <p className="text-sm text-muted-foreground">All tasks are done. 🎉</p>
          ) : (
            <ul className="divide-y">
              {tasks.map((t) => {
                const overdue = t.due_date ? daysUntil(t.due_date, tz) < 0 : false
                return (
                  <li key={t.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <span className="font-medium">{t.title}</span>
                    <span className="shrink-0 text-right text-xs text-muted-foreground">
                      {t.due_date ? <span className={overdue ? "font-medium text-destructive" : undefined}>{overdue ? "Overdue · " : ""}{formatDate(t.due_date)}</span> : "No date"}
                      <br />
                      {TASK_PRIORITY_LABELS[t.priority]} priority
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
        </Section>

        <Section title="Recent activity">
          {activity.length === 0 ? (
            <p className="text-sm text-muted-foreground">No activity yet.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {activity.map((a) => (
                <li key={a.id} className="flex justify-between gap-3">
                  <span>{a.summary ?? `${a.entity_type.replace(/_/g, " ")} ${a.action}d`}</span>
                  <time className="shrink-0 text-xs text-muted-foreground" dateTime={a.created_at}>
                    {formatDateTime(a.created_at, tz)}
                  </time>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </div>
  )
}

export default function WeddingOverviewPage(props: PageProps<"/w/[weddingId]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Overview params={props.params} />
    </Suspense>
  )
}
