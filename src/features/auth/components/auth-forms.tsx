"use client"

import Link from "next/link"
import { useSearchParams } from "next/navigation"

import { ActionForm, Field, SubmitButton } from "@/components/app/action-form"
import { TextInput } from "@/components/app/inputs"
import { signIn, signUp } from "@/features/auth/actions"

export function LoginForm() {
  const next = useSearchParams().get("next") ?? ""
  return (
    <ActionForm action={signIn} resetOnSuccess={false} className="flex flex-col gap-4">
      <input type="hidden" name="next" value={next} />
      <Field label="Email" name="email">
        <TextInput name="email" type="email" autoComplete="email" required />
      </Field>
      <Field label="Password" name="password">
        <TextInput name="password" type="password" autoComplete="current-password" required />
      </Field>
      <SubmitButton size="lg" className="h-10">
        Log in
      </SubmitButton>
      <p className="text-center text-sm text-muted-foreground">
        New here?{" "}
        <Link className="font-medium text-primary underline-offset-4 hover:underline" href={next ? `/signup?next=${encodeURIComponent(next)}` : "/signup"}>
          Create an account
        </Link>
      </p>
    </ActionForm>
  )
}

export function SignupForm() {
  const next = useSearchParams().get("next") ?? ""
  return (
    <ActionForm action={signUp} resetOnSuccess={false} className="flex flex-col gap-4">
      <input type="hidden" name="next" value={next} />
      <Field label="Your name" name="fullName">
        <TextInput name="fullName" autoComplete="name" required />
      </Field>
      <Field label="Email" name="email">
        <TextInput name="email" type="email" autoComplete="email" required />
      </Field>
      <Field label="Password" name="password" hint="At least 8 characters.">
        <TextInput name="password" type="password" autoComplete="new-password" required minLength={8} />
      </Field>
      <SubmitButton size="lg" className="h-10">
        Create account
      </SubmitButton>
      <p className="text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link className="font-medium text-primary underline-offset-4 hover:underline" href={next ? `/login?next=${encodeURIComponent(next)}` : "/login"}>
          Log in
        </Link>
      </p>
    </ActionForm>
  )
}
