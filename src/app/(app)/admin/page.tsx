import type { Metadata } from "next"
import { Suspense } from "react"

import { PageHeader, PageSkeleton, StatCard } from "@/components/app/display"
import { requireAdminPage } from "@/lib/authz"
import { createClient } from "@/lib/supabase/server"

export const metadata: Metadata = { title: "Admin", robots: { index: false } }

async function Admin() {
  await requireAdminPage()
  const supabase = await createClient()
  const { data } = await supabase.rpc("admin_platform_stats")
  const s = data?.[0]
  if (!s) return <p className="text-sm text-muted-foreground">Stats are unavailable.</p>
  const n = (v: number) => v.toLocaleString("en-US")
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
      <StatCard label="Total users" value={n(s.total_users)} />
      <StatCard label="Active weddings" value={n(s.active_weddings)} />
      <StatCard label="Approved planners" value={n(s.approved_planners)} />
      <StatCard label="Pending planners" value={n(s.pending_planners)} />
      <StatCard label="Pending vendors" value={n(s.pending_vendors)} />
      <StatCard label="Verified vendors" value={n(s.verified_vendors)} />
      <StatCard label="Active price records" value={n(s.active_price_records)} />
      <StatCard label="Unverified (sample) prices" value={n(s.unverified_price_records)} help="Must be reviewed before launch." />
      <StatCard label="Prices needing review" value={n(s.prices_needing_review)} />
    </div>
  )
}

export default function AdminPage() {
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8">
      <PageHeader title="Admin overview" description="Platform figures. Pricing, city and category editors are next on the roadmap." />
      <Suspense fallback={<PageSkeleton />}>
        <Admin />
      </Suspense>
    </main>
  )
}
