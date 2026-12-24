import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"

import { EmptyState, PageHeader, PageSkeleton } from "@/components/app/display"
import { Button } from "@/components/ui/button"
import { markNotificationsRead } from "@/features/weddings/actions"
import { requireUser } from "@/lib/authz"
import { formatDateTime } from "@/lib/dates"
import { createClient } from "@/lib/supabase/server"
import { cn } from "@/lib/utils"

export const metadata: Metadata = { title: "Notifications", robots: { index: false } }

async function Notifications() {
  const user = await requireUser("/notifications")
  const supabase = await createClient()
  const { data } = await supabase
    .from("notifications")
    .select("id, title, body, link, read_at, created_at")
    .order("created_at", { ascending: false })
    .limit(50)
  const items = data ?? []
  const hasUnread = items.some((n) => !n.read_at)
  return (
    <>
      <PageHeader
        title="Notifications"
        description="Reminders for tasks and payments that are due soon."
        actions={
          hasUnread ? (
            <form action={markNotificationsRead}>
              <Button type="submit" variant="outline" size="sm">
                Mark all as read
              </Button>
            </form>
          ) : null
        }
      />
      {items.length === 0 ? (
        <EmptyState title="You're all caught up" description="We'll remind you here when tasks or payments are due." />
      ) : (
        <ul className="divide-y rounded-xl border bg-card">
          {items.map((n) => (
            <li key={n.id} className={cn("p-4", !n.read_at && "bg-accent/50")}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-medium">{n.link ? <Link href={n.link} className="hover:underline">{n.title}</Link> : n.title}</p>
                  {n.body ? <p className="mt-0.5 text-sm text-muted-foreground">{n.body}</p> : null}
                </div>
                <time className="shrink-0 text-xs text-muted-foreground" dateTime={n.created_at}>
                  {formatDateTime(n.created_at, user.timezone)}
                </time>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

export default function NotificationsPage() {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <Suspense fallback={<PageSkeleton />}>
        <Notifications />
      </Suspense>
    </main>
  )
}
