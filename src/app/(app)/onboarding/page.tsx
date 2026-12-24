import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { Suspense } from "react"

import { PageSkeleton } from "@/components/app/display"
import { OnboardingForm } from "@/features/weddings/components/onboarding-form"
import { WeddingFields } from "@/features/weddings/components/wedding-fields"
import { getCities } from "@/features/weddings/queries"
import { requireUser } from "@/lib/authz"

export const metadata: Metadata = { title: "Welcome", robots: { index: false } }

async function Onboarding() {
  const user = await requireUser("/onboarding")
  if (user.onboarded) redirect("/dashboard")
  const cities = await getCities()
  return (
    <OnboardingForm
      defaultName={user.fullName ?? ""}
      cities={cities}
      weddingFields={<WeddingFields cities={cities} titlePlaceholder="e.g. Our wedding" />}
    />
  )
}

export default function OnboardingPage() {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <h1 className="text-2xl font-semibold tracking-tight">Welcome! Let&apos;s set up your plan</h1>
      <p className="mb-6 mt-1 text-sm text-muted-foreground">
        A few details let us prepare a budget estimate and checklist. You can change everything later.
      </p>
      <div className="rounded-2xl border bg-card p-5 sm:p-6">
        <Suspense fallback={<PageSkeleton />}>
          <Onboarding />
        </Suspense>
      </div>
    </main>
  )
}
