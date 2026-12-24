import type { Metadata } from "next"
import { Suspense } from "react"

import { ActionForm, SubmitButton } from "@/components/app/action-form"
import { PageSkeleton } from "@/components/app/display"
import { createWedding } from "@/features/weddings/actions"
import { WeddingFields } from "@/features/weddings/components/wedding-fields"
import { getCities } from "@/features/weddings/queries"
import { requireOnboardedUser } from "@/lib/authz"

export const metadata: Metadata = { title: "New wedding", robots: { index: false } }

async function NewWeddingForm() {
  await requireOnboardedUser("/weddings/new")
  const cities = await getCities()
  return (
    <ActionForm action={createWedding} resetOnSuccess={false} className="flex flex-col gap-6">
      <WeddingFields cities={cities} />
      <SubmitButton size="lg" className="h-11 self-start px-6">
        Create wedding plan
      </SubmitButton>
    </ActionForm>
  )
}

export default function NewWeddingPage() {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <h1 className="text-2xl font-semibold tracking-tight">Create a wedding plan</h1>
      <p className="mb-6 mt-1 text-sm text-muted-foreground">We&apos;ll add the standard budget categories and a checklist for you.</p>
      <div className="rounded-2xl border bg-card p-5 sm:p-6">
        <Suspense fallback={<PageSkeleton />}>
          <NewWeddingForm />
        </Suspense>
      </div>
    </main>
  )
}
