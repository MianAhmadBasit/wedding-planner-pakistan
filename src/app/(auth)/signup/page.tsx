import type { Metadata } from "next"
import { Suspense } from "react"

import { SignupForm } from "@/features/auth/components/auth-forms"

export const metadata: Metadata = { title: "Create your account" }

export default function SignupPage() {
  return (
    <>
      <h1 className="text-xl font-semibold">Create your account</h1>
      <p className="mb-5 mt-1 text-sm text-muted-foreground">Free to use. Your plan stays private to you and the family you invite.</p>
      <Suspense fallback={<div className="h-72 animate-pulse rounded-lg bg-muted" />}>
        <SignupForm />
      </Suspense>
    </>
  )
}
