"use server"

import { redirect } from "next/navigation"
import { z } from "zod"

import { fail, ok, runAction, type ActionResult } from "@/lib/action-result"
import { formObject } from "@/lib/forms"
import { createClient } from "@/lib/supabase/server"

const email = z.email({ message: "Enter a valid email address." }).max(254)

/** Only allow same-site relative redirects (no open redirect). */
function safeNext(next: string | undefined | null): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return "/dashboard"
  return next
}

const signInSchema = z.object({
  email,
  password: z.string().min(1, "Enter your password."),
  next: z.string().optional(),
})

export async function signIn(_prev: unknown, formData: FormData): Promise<ActionResult<null>> {
  let destination = "/dashboard"
  const result = await runAction<null>(async () => {
    const input = signInSchema.parse(formObject(formData))
    const supabase = await createClient()
    const { error } = await supabase.auth.signInWithPassword({ email: input.email, password: input.password })
    if (error) return fail("Email or password is incorrect.")
    destination = safeNext(input.next)
    return ok(null)
  })
  if (result.ok) redirect(destination)
  return result
}

const signUpSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your name.").max(120),
  email,
  password: z
    .string()
    .min(8, "Use at least 8 characters.")
    .max(72, "Use 72 characters or fewer."),
  next: z.string().optional(),
})

export async function signUp(_prev: unknown, formData: FormData): Promise<ActionResult<null>> {
  let destination = "/onboarding"
  const result = await runAction<null>(async () => {
    const input = signUpSchema.parse(formObject(formData))
    const supabase = await createClient()
    const { data, error } = await supabase.auth.signUp({
      email: input.email,
      password: input.password,
      options: { data: { full_name: input.fullName } },
    })
    if (error) {
      if (error.code === "user_already_exists") return fail("An account with this email already exists. Please log in.")
      if (error.code === "weak_password") return fail("Please choose a stronger password.")
      return fail(error.message || "Could not create your account. Please try again.")
    }
    if (!data.session) {
      return ok(null, "Check your email to confirm your account, then log in.")
    }
    const next = input.next ? safeNext(input.next) : null
    destination = next && next !== "/dashboard" ? next : "/onboarding"
    return ok(null, "redirect")
  })
  if (result.ok && result.message === "redirect") redirect(destination)
  return result
}

export async function signOut(): Promise<void> {
  const supabase = await createClient()
  await supabase.auth.signOut()
  redirect("/login")
}
