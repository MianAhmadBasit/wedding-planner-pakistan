import type { ComponentProps } from "react"

import { cn } from "@/lib/utils"

const base =
  "h-9 w-full min-w-0 rounded-lg border border-input bg-white px-3 py-1 text-sm outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:opacity-50 in-data-invalid:border-destructive"

export function TextInput({ className, ...props }: ComponentProps<"input">) {
  return <input id={props.name} className={cn(base, className)} {...props} />
}

/** Text input for PKR amounts. Parsed on the server (accepts 2.5 lakh, 1 crore, 50k...). */
export function MoneyInput({ className, ...props }: ComponentProps<"input">) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-xs font-medium text-muted-foreground">
        PKR
      </span>
      <input id={props.name} inputMode="decimal" autoComplete="off" className={cn(base, "pl-11", className)} {...props} />
    </div>
  )
}

export function NativeSelect({ className, children, ...props }: ComponentProps<"select">) {
  return (
    <select id={props.name} className={cn(base, "pr-8", className)} {...props}>
      {children}
    </select>
  )
}

export function TextArea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea id={props.name} rows={3} className={cn(base, "h-auto py-2", className)} {...props} />
}

export function CheckboxField({ label, className, ...props }: ComponentProps<"input"> & { label: string }) {
  const id = props.id ?? `${props.name}-${String(props.value ?? "on")}`
  return (
    <label htmlFor={id} className={cn("flex cursor-pointer items-center gap-2 text-sm", className)}>
      <input id={id} type="checkbox" className="size-4 accent-primary" {...props} />
      {label}
    </label>
  )
}
