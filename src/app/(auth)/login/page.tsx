import type { Metadata } from "next"
import { Suspense } from "react"

import { LoginForm } from "@/features/auth/components/auth-forms"

export const metadata: Metadata = { title: "Log in" }

export default function LoginPage() {
  return (
    <>
      <h1 className="text-xl font-semibold">Welcome back</h1>
      <p className="mb-5 mt-1 text-sm text-muted-foreground">Log in to continue planning.</p>
      <Suspense fallback={<div className="h-56 animate-pulse rounded-lg bg-muted" />}>
        <LoginForm />
      </Suspense>
    </>
  )
}
