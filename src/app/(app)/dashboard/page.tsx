import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { Suspense } from "react"
import { CalendarDays, MapPin, Plus, Users } from "lucide-react"

import { EmptyState, MoneyText, PageHeader, PageSkeleton, StatusPill } from "@/components/app/display"
import { Button } from "@/components/ui/button"
import { getMyWeddings } from "@/features/weddings/queries"
import { requireOnboardedUser } from "@/lib/authz"
import { formatDate, formatMonthYear } from "@/lib/dates"
import { MEMBER_ROLE_LABELS } from "@/lib/labels"

export const metadata: Metadata = { title: "My weddings", robots: { index: false } }

async function Weddings() {
  const user = await requireOnboardedUser("/dashboard")
  const memberships = await getMyWeddings(user.id)
  // Planner/vendor workspaces arrive in later phases; until then they land on a "coming soon" page.
  if (user.accountType !== "customer" && !user.roles.includes("admin") && memberships.length === 0) redirect("/pending")

  return (
    <>
      <PageHeader
        title={`Assalam-o-Alaikum${user.fullName ? `, ${user.fullName.split(" ")[0]}` : ""}`}
        description="Choose a wedding plan to continue, or start a new one."
        actions={
          <Button asChild>
            <Link href="/weddings/new">
              <Plus /> New wedding
            </Link>
          </Button>
        }
      />
      {user.roles.includes("admin") ? (
        <p className="mb-4 text-sm">
          <Link href="/admin" className="font-medium text-primary underline-offset-4 hover:underline">
            Open the admin area →
          </Link>
        </p>
      ) : null}
      {memberships.length === 0 ? (
        <EmptyState
          title="No wedding plans yet"
          description="Create your first plan to get an indicative budget and a ready-made checklist."
          action={
            <Button asChild>
              <Link href="/weddings/new">Create a wedding plan</Link>
            </Button>
          }
        />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {memberships.map(({ member_role, wedding }) => {
            if (!wedding) return null
            const date = wedding.wedding_date
              ? wedding.date_is_approximate
                ? `Around ${formatMonthYear(wedding.wedding_date)}`
                : formatDate(wedding.wedding_date)
              : "Date not set"
            return (
              <li key={wedding.id}>
                <Link
                  href={`/w/${wedding.id}`}
                  className="block rounded-xl border bg-card p-5 transition-colors hover:border-primary/40 hover:bg-accent/40"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="font-semibold">{wedding.title}</h2>
                    <StatusPill tone={member_role === "owner" ? "primary" : "neutral"}>{MEMBER_ROLE_LABELS[member_role]}</StatusPill>
                  </div>
                  <dl className="mt-3 grid gap-1.5 text-sm text-muted-foreground">
                    <div className="flex items-center gap-2">
                      <CalendarDays className="size-4" aria-hidden />
                      <dt className="sr-only">Date</dt>
                      <dd>{date}</dd>
                    </div>
                    <div className="flex items-center gap-2">
                      <MapPin className="size-4" aria-hidden />
                      <dt className="sr-only">City</dt>
                      <dd>{wedding.custom_city_name ?? wedding.city?.name ?? "City not set"}</dd>
                    </div>
                    <div className="flex items-center gap-2">
                      <Users className="size-4" aria-hidden />
                      <dt className="sr-only">Guests</dt>
                      <dd>{wedding.guest_count.toLocaleString("en-US")} guests</dd>
                    </div>
                  </dl>
                  <p className="mt-3 text-sm">
                    Budget: <MoneyText value={wedding.total_budget} className="font-semibold" />
                  </p>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}

export default function DashboardPage() {
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8">
      <Suspense fallback={<PageSkeleton />}>
        <Weddings />
      </Suspense>
    </main>
  )
}
