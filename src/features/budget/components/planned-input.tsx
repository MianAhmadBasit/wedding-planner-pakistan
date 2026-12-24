"use client"

import { useFieldError } from "@/components/app/action-form"
import { MoneyInput } from "@/components/app/inputs"

export function PlannedInput({
  name,
  defaultValue,
  label,
  disabled,
}: {
  name: string
  defaultValue: string
  label: string
  disabled?: boolean
}) {
  const error = useFieldError(name)
  return (
    <div data-invalid={error ? "" : undefined} className="w-40">
      <MoneyInput name={name} id={name} defaultValue={defaultValue} aria-label={label} aria-invalid={error ? true : undefined} disabled={disabled} />
      {error ? <p className="mt-1 text-xs text-destructive">{error}</p> : null}
    </div>
  )
}
