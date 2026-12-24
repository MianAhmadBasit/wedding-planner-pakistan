import type { ReactNode } from "react"
import { AlertTriangle, CheckCircle2, Info, OctagonAlert } from "lucide-react"

import { messages } from "@/i18n/messages"
import { formatPKR, toPaisa } from "@/lib/money"
import { cn } from "@/lib/utils"

export function MoneyText({
  value,
  className,
  signed,
}: {
  value: number | bigint | null | undefined
  className?: string
  signed?: boolean
}) {
  if (value === null || value === undefined) return <span className={className}>—</span>
  const paisa = typeof value === "bigint" ? value : toPaisa(value)
  return <span className={cn("tabular-nums", paisa < 0n && "text-destructive", className)}>{formatPKR(paisa, { signed })}</span>
}

export type Health = "on_track" | "near_limit" | "over_budget"

/** Health uses an icon + text, never colour alone. */
export function HealthBadge({ health, className }: { health: string; className?: string }) {
  const h = (["on_track", "near_limit", "over_budget"].includes(health) ? health : "on_track") as Health
  const styles: Record<Health, string> = {
    on_track: "bg-success-soft text-success",
    near_limit: "bg-warning-soft text-warning",
    over_budget: "bg-danger-soft text-destructive",
  }
  const Icon = h === "on_track" ? CheckCircle2 : h === "near_limit" ? AlertTriangle : OctagonAlert
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold", styles[h], className)}>
      <Icon className="size-3.5" aria-hidden />
      {messages.health[h]}
    </span>
  )
}

export function StatCard({
  label,
  value,
  help,
  emphasis,
}: {
  label: string
  value: ReactNode
  help?: string
  emphasis?: boolean
}) {
  return (
    <div className={cn("rounded-xl border bg-card p-4", emphasis && "border-primary/30 bg-accent")}>
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className="mt-1 text-lg font-semibold tracking-tight sm:text-xl">{value}</p>
      {help ? <p className="mt-1 text-xs leading-snug text-muted-foreground">{help}</p> : null}
    </div>
  )
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string
  description?: string
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed bg-card px-6 py-10 text-center">
      <p className="font-medium">{title}</p>
      {description ? <p className="max-w-md text-sm text-muted-foreground">{description}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  )
}

export function Notice({
  tone = "info",
  children,
  className,
}: {
  tone?: "info" | "warning" | "danger" | "success"
  children: ReactNode
  className?: string
}) {
  const styles = {
    info: "bg-accent text-accent-foreground",
    warning: "bg-warning-soft text-warning",
    danger: "bg-danger-soft text-destructive",
    success: "bg-success-soft text-success",
  }
  const Icon = tone === "warning" ? AlertTriangle : tone === "danger" ? OctagonAlert : tone === "success" ? CheckCircle2 : Info
  return (
    <div className={cn("flex items-start gap-2 rounded-lg px-3 py-2.5 text-sm", styles[tone], className)} role="note">
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div>{children}</div>
    </div>
  )
}

export function EstimateDisclaimer({ className }: { className?: string }) {
  return (
    <Notice tone="info" className={className}>
      <strong className="font-semibold">Indicative estimate only.</strong> Actual prices depend on date, location, guest
      count, vendor, package, and availability. {messages.disclaimer.sample}
    </Notice>
  )
}

export function StatusPill({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "success" | "warning" | "danger" | "primary" }) {
  const styles = {
    neutral: "bg-muted text-foreground",
    success: "bg-success-soft text-success",
    warning: "bg-warning-soft text-warning",
    danger: "bg-danger-soft text-destructive",
    primary: "bg-accent text-accent-foreground",
  }
  return <span className={cn("inline-flex rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap", styles[tone])}>{children}</span>
}

export function paymentStatusTone(status: string): "neutral" | "success" | "warning" | "danger" {
  if (status === "paid") return "success"
  if (status === "partially_paid") return "warning"
  if (status === "overdue") return "danger"
  return "neutral"
}

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description ? <p className="mt-1 text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  )
}

export function Section({ title, description, children, actions, className }: { title: string; description?: string; children: ReactNode; actions?: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-xl border bg-card p-4 sm:p-5", className)}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-semibold">{title}</h2>
          {description ? <p className="mt-0.5 text-sm text-muted-foreground">{description}</p> : null}
        </div>
        {actions}
      </div>
      {children}
    </section>
  )
}

export function PageSkeleton() {
  return (
    <div className="animate-pulse space-y-4" aria-busy="true" aria-label="Loading">
      <div className="h-8 w-56 rounded bg-muted" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-24 rounded-xl bg-muted" />
        ))}
      </div>
      <div className="h-64 rounded-xl bg-muted" />
    </div>
  )
}
