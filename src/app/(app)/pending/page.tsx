import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { Clock } from "lucide-react"

import { PageSkeleton } from "@/components/app/display"
import { Button } from "@/components/ui/button"
import { requireOnboardedUser } from "@/lib/authz"

export const metadata: Metadata = { title: "Coming soon", robots: { index: false } }

async function Pending() {
  const user = await requireOnboardedUser("/pending")
  const kind = user.accountType === "vendor" ? "vendor" : "planner"
  return (
    <div className="rounded-2xl border bg-card p-8 text-center">
      <Clock className="mx-auto size-8 text-primary" aria-hidden />
      <h1 className="mt-3 text-xl font-semibold">Thanks for joining as a {kind}</h1>
      <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
        The {kind === "vendor" ? "vendor marketplace" : "planner workspace"} is being prepared. We&apos;ll let you know when it
        opens. In the meantime you can still plan a wedding of your own.
      </p>
      <Button asChild className="mt-5">
        <Link href="/weddings/new">Plan a wedding</Link>
      </Button>
    </div>
  )
}

export default function PendingPage() {
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-12">
      <Suspense fallback={<PageSkeleton />}>
        <Pending />
      </Suspense>
    </main>
  )
}
