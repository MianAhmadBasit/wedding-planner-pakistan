"use client"

import { createContext, startTransition, useActionState, useContext, useEffect, useRef, type ReactNode } from "react"
import { Loader2 } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export type FormState =
  | { ok: true; data?: unknown; message?: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string> }
  | null

export type FormAction = (prev: FormState, formData: FormData) => Promise<FormState>

const FormStateContext = createContext<FormState>(null)
const PendingContext = createContext(false)

/**
 * Wraps a server action in a <form> with pending, error and success states.
 * Field-level errors are shown by <Field>; the summary error is shown here.
 */
export function ActionForm({
  action,
  children,
  className,
  confirmMessage,
  resetOnSuccess = true,
  successToast = true,
}: {
  action: FormAction
  children: ReactNode
  className?: string
  confirmMessage?: string
  resetOnSuccess?: boolean
  successToast?: boolean
}) {
  const [state, formAction, isPending] = useActionState(action, null)
  const formRef = useRef<HTMLFormElement>(null)

  useEffect(() => {
    if (!state) return
    if (state.ok) {
      if (successToast && state.message) toast.success(state.message)
      if (resetOnSuccess) formRef.current?.reset()
    } else if (!state.fieldErrors) {
      toast.error(state.error)
    }
  }, [state, resetOnSuccess, successToast])

  return (
    <FormStateContext.Provider value={state}>
      <PendingContext.Provider value={isPending}>
      <form
        ref={formRef}
        action={formAction}
        className={className}
        noValidate
        onSubmit={(e) => {
          // Submit manually so React does not clear the form automatically:
          // after an error the user's input must stay in place. We reset
          // ourselves only after a successful submit.
          e.preventDefault()
          if (isPending) return
          if (confirmMessage && !window.confirm(confirmMessage)) return
          const formData = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter)
          startTransition(() => formAction(formData))
        }}
      >
        {state && !state.ok && state.fieldErrors ? (
          <p role="alert" className="mb-3 rounded-md bg-danger-soft px-3 py-2 text-sm text-destructive">
            {state.error}
            {state.fieldErrors._form ? ` ${state.fieldErrors._form}` : ""}
          </p>
        ) : null}
        {children}
      </form>
      </PendingContext.Provider>
    </FormStateContext.Provider>
  )
}

export function useFieldError(name: string): string | undefined {
  const state = useContext(FormStateContext)
  if (!state || state.ok) return undefined
  return state.fieldErrors?.[name]
}

export function Field({
  label,
  name,
  hint,
  children,
  className,
  htmlFor,
}: {
  label: string
  name: string
  htmlFor?: string
  hint?: ReactNode
  children: ReactNode
  className?: string
}) {
  const error = useFieldError(name)
  return (
    <div className={cn("flex flex-col gap-1.5", className)} data-invalid={error ? "" : undefined}>
      <label htmlFor={htmlFor ?? name} className="text-sm font-medium">
        {label}
      </label>
      {children}
      {hint && !error ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
      {error ? (
        <p id={`${name}-error`} className="text-xs font-medium text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}

export function SubmitButton({
  children,
  variant,
  size,
  className,
}: {
  children: ReactNode
  variant?: "default" | "outline" | "secondary" | "ghost" | "destructive" | "link"
  size?: "default" | "sm" | "lg" | "xs"
  className?: string
}) {
  const pending = useContext(PendingContext)
  return (
    <Button type="submit" disabled={pending} variant={variant} size={size} className={className} aria-busy={pending}>
      {pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
      {children}
    </Button>
  )
}
