"use client"

import { useState, type ReactNode } from "react"

import { ActionForm, Field, SubmitButton } from "@/components/app/action-form"
import { NativeSelect, TextInput } from "@/components/app/inputs"
import { completeOnboarding } from "@/features/weddings/actions"
import { cn } from "@/lib/utils"

type AccountType = "customer" | "planner" | "vendor"

const options: { value: AccountType; title: string; body: string }[] = [
  { value: "customer", title: "I'm planning a wedding", body: "For couples and families." },
  { value: "planner", title: "I'm a wedding planner", body: "Planner workspace is coming soon." },
  { value: "vendor", title: "I'm a vendor", body: "Vendor marketplace is coming soon." },
]

export function OnboardingForm({
  defaultName,
  cities,
  weddingFields,
}: {
  defaultName: string
  cities: { id: string; name: string }[]
  weddingFields: ReactNode
}) {
  const [accountType, setAccountType] = useState<AccountType>("customer")
  return (
    <ActionForm action={completeOnboarding} resetOnSuccess={false} className="flex flex-col gap-6">
      <fieldset>
        <legend className="mb-2 text-sm font-medium">How will you use the app?</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {options.map((o) => (
            <label
              key={o.value}
              className={cn(
                "flex cursor-pointer flex-col rounded-lg border bg-white p-3 text-sm",
                accountType === o.value && "border-primary ring-2 ring-primary/20",
              )}
            >
              <span className="flex items-center gap-2 font-medium">
                <input
                  type="radio"
                  name="accountType"
                  value={o.value}
                  checked={accountType === o.value}
                  onChange={() => setAccountType(o.value)}
                  className="accent-primary"
                />
                {o.title}
              </span>
              <span className="mt-1 text-xs text-muted-foreground">{o.body}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Your name" name="fullName">
          <TextInput name="fullName" defaultValue={defaultName} autoComplete="name" required />
        </Field>
        <Field label="Phone (optional)" name="phone" hint="e.g. 0300 1234567">
          <TextInput name="phone" type="tel" autoComplete="tel" />
        </Field>
        <Field label="Preferred language" name="language" hint="Urdu interface is coming soon.">
          <NativeSelect name="language" defaultValue="en">
            <option value="en">English</option>
            <option value="ur">اردو (Urdu)</option>
          </NativeSelect>
        </Field>
        {accountType !== "customer" ? (
          <Field label="Your city" name="cityId">
            <NativeSelect name="cityId" defaultValue="">
              <option value="">Select a city</option>
              {cities.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </NativeSelect>
          </Field>
        ) : null}
      </div>

      {accountType === "customer" ? (
        <div className="rounded-xl border bg-muted/40 p-4">
          <h2 className="mb-4 font-semibold">Your wedding</h2>
          {weddingFields}
        </div>
      ) : null}

      <SubmitButton size="lg" className="h-11 self-start px-6">
        {accountType === "customer" ? "Create my wedding plan" : "Continue"}
      </SubmitButton>
    </ActionForm>
  )
}
