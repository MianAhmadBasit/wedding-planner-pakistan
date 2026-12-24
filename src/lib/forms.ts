import { z } from "zod"

import { parsePkrToPaisa } from "@/lib/money"

/**
 * Zod field helpers for FormData-driven server actions. FormData gives strings
 * (or nothing for unchecked boxes), so every helper starts from an optional string.
 */

export const uuid = z.uuid({ message: "Invalid reference." })

export const requiredText = (max: number, label = "This field") =>
  z
    .string({ message: `${label} is required.` })
    .trim()
    .min(1, `${label} is required.`)
    .max(max, `${label} must be ${max} characters or fewer.`)

export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Must be ${max} characters or fewer.`)
    .optional()
    .transform((v) => (v ? v : null))

export const optionalUuid = z
  .string()
  .optional()
  .transform((v) => (v ? v : null))
  .pipe(z.uuid({ message: "Invalid selection." }).nullable())

/** Required PKR amount -> bigint paisa. */
export const money = (label = "Amount", { allowZero = false } = {}) =>
  z.string({ message: `${label} is required.` }).transform((value, ctx) => {
    const paisa = parsePkrToPaisa(value)
    if (paisa === null) {
      ctx.addIssue({ code: "custom", message: `${label}: enter an amount such as 250000, 2.5 lakh or 1 crore.` })
      return z.NEVER
    }
    if (!allowZero && paisa === 0n) {
      ctx.addIssue({ code: "custom", message: `${label} must be more than zero.` })
      return z.NEVER
    }
    return paisa
  })

/** Optional PKR amount -> bigint paisa | null. */
export const optionalMoney = (label = "Amount") =>
  z
    .string()
    .optional()
    .transform((value, ctx) => {
      if (!value || value.trim() === "") return null
      const paisa = parsePkrToPaisa(value)
      if (paisa === null) {
        ctx.addIssue({ code: "custom", message: `${label}: enter an amount such as 250000 or 2.5 lakh.` })
        return z.NEVER
      }
      return paisa
    })

export const intField = (label: string, min: number, max: number) =>
  z.coerce
    .number({ message: `${label} must be a number.` })
    .int(`${label} must be a whole number.`)
    .min(min, `${label} must be at least ${min}.`)
    .max(max, `${label} must be at most ${max.toLocaleString("en-US")}.`)

export const optionalInt = (label: string, min: number, max: number) =>
  z
    .string()
    .optional()
    .transform((v) => (v === undefined || v.trim() === "" ? null : Number(v)))
    .pipe(
      z
        .number({ message: `${label} must be a number.` })
        .int(`${label} must be a whole number.`)
        .min(min, `${label} must be at least ${min}.`)
        .max(max, `${label} must be at most ${max.toLocaleString("en-US")}.`)
        .nullable(),
    )

export const optionalDate = z
  .string()
  .optional()
  .transform((v) => (v ? v : null))
  .pipe(z.iso.date({ message: "Enter a valid date." }).nullable())

export const requiredDate = (label = "Date") => z.iso.date({ message: `${label} is required.` })

export const checkbox = z
  .string()
  .optional()
  .transform((v) => v === "on" || v === "true")

/** Pakistani-friendly phone input -> E.164 or null. "0300 1234567" -> "+923001234567". */
export const optionalPhone = z
  .string()
  .optional()
  .transform((value, ctx) => {
    if (!value || value.trim() === "") return null
    let digits = value.replace(/[\s\-()]/g, "")
    if (digits.startsWith("00")) digits = "+" + digits.slice(2)
    if (digits.startsWith("0")) digits = "+92" + digits.slice(1)
    if (!digits.startsWith("+")) digits = "+" + digits
    if (!/^\+[1-9][0-9]{7,14}$/.test(digits)) {
      ctx.addIssue({ code: "custom", message: "Enter a valid phone number, e.g. 0300 1234567 or +92 300 1234567." })
      return z.NEVER
    }
    return digits
  })

/** FormData -> plain object (single values) for zod parsing. */
export function formObject(formData: FormData): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [key, value] of formData.entries()) {
    if (typeof value === "string" && !(key in out)) out[key] = value
  }
  return out
}
