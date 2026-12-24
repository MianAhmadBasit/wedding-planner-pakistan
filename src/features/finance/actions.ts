"use server"

import { refresh } from "next/cache"
import { z } from "zod"

import { dbFail, fail, ok, runAction, type ActionResult } from "@/lib/action-result"
import { assertWeddingEditor } from "@/lib/authz"
import {
  checkbox,
  formObject,
  money,
  optionalDate,
  optionalMoney,
  optionalPhone,
  optionalText,
  optionalUuid,
  requiredDate,
  requiredText,
  uuid,
} from "@/lib/forms"
import { todayInTz } from "@/lib/dates"
import { toDbAmount } from "@/lib/money"
import { createClient } from "@/lib/supabase/server"

const method = z.enum(["cash", "bank_transfer", "cheque", "card", "mobile_wallet", "other"], { message: "Choose a payment method." })
const bookingStatus = z.enum(["enquiry", "quotation_sent", "negotiation", "confirmed", "completed", "cancelled"], {
  message: "Choose a status.",
})

// ---------------------------------------------------------------------------
// Bookings
// ---------------------------------------------------------------------------

const bookingSchema = z.object({
  weddingId: uuid,
  categoryId: uuid,
  eventId: optionalUuid,
  vendorName: requiredText(160, "Vendor name"),
  vendorPhone: optionalPhone,
  title: requiredText(160, "Service"),
  agreedAmount: money("Agreed amount"),
  status: bookingStatus.default("confirmed"),
  serviceDate: optionalDate,
  notes: optionalText(4000),
  depositAmount: optionalMoney("Deposit"),
  depositDueDate: optionalDate,
  depositPaid: checkbox,
  depositMethod: method.default("cash"),
})

export async function createBooking(_prev: unknown, formData: FormData): Promise<ActionResult<null>> {
  return runAction(async () => {
    const input = bookingSchema.parse(formObject(formData))
    const access = await assertWeddingEditor(input.weddingId)
    if (input.depositAmount !== null && input.depositAmount > input.agreedAmount) {
      return fail("Please check the highlighted fields.", { depositAmount: "Deposit cannot be more than the agreed amount." })
    }
    if (input.depositPaid && input.depositAmount && !["confirmed", "completed"].includes(input.status)) {
      return fail("Please check the highlighted fields.", { status: "Payments can only be recorded for confirmed or completed bookings." })
    }
    const supabase = await createClient()
    const { data: booking, error } = await supabase
      .from("bookings")
      .insert({
        wedding_id: input.weddingId,
        category_id: input.categoryId,
        event_id: input.eventId,
        vendor_name: input.vendorName,
        vendor_phone: input.vendorPhone,
        title: input.title,
        agreed_amount: toDbAmount(input.agreedAmount),
        status: input.status,
        service_date: input.serviceDate,
        notes: input.notes,
      })
      .select("id")
      .single()
    if (error) return dbFail(error)

    if (input.depositAmount && input.depositAmount > 0n) {
      const { error: iError } = await supabase.from("booking_instalments").insert({
        booking_id: booking.id,
        wedding_id: input.weddingId,
        kind: "deposit",
        label: "Deposit",
        amount: toDbAmount(input.depositAmount),
        due_date: input.depositDueDate ?? (input.depositPaid ? todayInTz(access.user.timezone) : null),
      })
      if (iError) return dbFail(iError)
      if (input.depositPaid) {
        const { error: pError } = await supabase.from("payments").insert({
          wedding_id: input.weddingId,
          booking_id: booking.id,
          direction: "payment",
          payee_type: "vendor",
          payee_name: input.vendorName,
          amount: toDbAmount(input.depositAmount),
          payment_date: todayInTz(access.user.timezone),
          method: input.depositMethod,
          notes: "Deposit",
        })
        if (pError) return dbFail(pError)
      }
    }
    refresh()
    return ok(null, "Booking added.")
  })
}

const bookingUpdateSchema = z.object({
  weddingId: uuid,
  id: uuid,
  status: bookingStatus,
  agreedAmount: money("Agreed amount"),
  serviceDate: optionalDate,
  notes: optionalText(4000),
})

export async function updateBooking(_prev: unknown, formData: FormData): Promise<ActionResult<null>> {
  return runAction(async () => {
    const input = bookingUpdateSchema.parse(formObject(formData))
    await assertWeddingEditor(input.weddingId)
    const supabase = await createClient()
    const { error } = await supabase
      .from("bookings")
      .update({
        status: input.status,
        agreed_amount: toDbAmount(input.agreedAmount),
        service_date: input.serviceDate,
        notes: input.notes,
      })
      .eq("id", input.id)
      .eq("wedding_id", input.weddingId)
    if (error) return dbFail(error)
    refresh()
    return ok(null, "Booking saved.")
  })
}

const idSchema = z.object({ weddingId: uuid, id: uuid })

export async function deleteBooking(_prev: unknown, formData: FormData): Promise<ActionResult<null>> {
  return runAction(async () => {
    const input = idSchema.parse(formObject(formData))
    await assertWeddingEditor(input.weddingId)
    const supabase = await createClient()
    const { error } = await supabase.from("bookings").delete().eq("id", input.id).eq("wedding_id", input.weddingId)
    if (error) return dbFail(error)
    refresh()
    return ok(null, "Booking deleted.")
  })
}

const instalmentSchema = z.object({
  weddingId: uuid,
  bookingId: uuid,
  kind: z.enum(["deposit", "instalment", "final"]).default("instalment"),
  label: requiredText(80, "Label"),
  amount: money("Amount"),
  dueDate: optionalDate,
})

export async function addInstalment(_prev: unknown, formData: FormData): Promise<ActionResult<null>> {
  return runAction(async () => {
    const input = instalmentSchema.parse(formObject(formData))
    await assertWeddingEditor(input.weddingId)
    const supabase = await createClient()
    const { error } = await supabase.from("booking_instalments").insert({
      booking_id: input.bookingId,
      wedding_id: input.weddingId,
      kind: input.kind,
      label: input.label,
      amount: toDbAmount(input.amount),
      due_date: input.dueDate,
    })
    if (error) return dbFail(error)
    refresh()
    return ok(null, "Instalment scheduled.")
  })
}

export async function deleteInstalment(_prev: unknown, formData: FormData): Promise<ActionResult<null>> {
  return runAction(async () => {
    const input = idSchema.parse(formObject(formData))
    await assertWeddingEditor(input.weddingId)
    const supabase = await createClient()
    const { error } = await supabase.from("booking_instalments").delete().eq("id", input.id).eq("wedding_id", input.weddingId)
    if (error) return dbFail(error)
    refresh()
    return ok(null, "Instalment removed.")
  })
}

// ---------------------------------------------------------------------------
// Expenses
// ---------------------------------------------------------------------------

const expenseSchema = z.object({
  weddingId: uuid,
  categoryId: uuid,
  eventId: optionalUuid,
  title: requiredText(160, "Title"),
  vendorName: optionalText(160),
  amount: money("Amount"),
  expenseDate: requiredDate("Expense date"),
  dueDate: optionalDate,
  preferredMethod: method.optional(),
  notes: optionalText(4000),
  paidNow: checkbox,
})

export async function createExpense(_prev: unknown, formData: FormData): Promise<ActionResult<null>> {
  return runAction(async () => {
    const raw = formObject(formData)
    const input = expenseSchema.parse({ ...raw, preferredMethod: raw.preferredMethod || undefined })
    await assertWeddingEditor(input.weddingId)
    const supabase = await createClient()
    const { data: expense, error } = await supabase
      .from("expenses")
      .insert({
        wedding_id: input.weddingId,
        category_id: input.categoryId,
        event_id: input.eventId,
        title: input.title,
        vendor_name: input.vendorName,
        amount: toDbAmount(input.amount),
        expense_date: input.expenseDate,
        due_date: input.dueDate,
        preferred_method: input.preferredMethod ?? null,
        notes: input.notes,
      })
      .select("id")
      .single()
    if (error) return dbFail(error)
    if (input.paidNow) {
      const { error: pError } = await supabase.from("payments").insert({
        wedding_id: input.weddingId,
        expense_id: expense.id,
        direction: "payment",
        payee_type: "vendor",
        payee_name: input.vendorName,
        amount: toDbAmount(input.amount),
        payment_date: input.expenseDate,
        method: input.preferredMethod ?? "cash",
      })
      if (pError) return dbFail(pError)
    }
    refresh()
    return ok(null, input.paidNow ? "Expense added and marked as paid." : "Expense added.")
  })
}

const expenseUpdateSchema = expenseSchema.omit({ paidNow: true }).extend({ id: uuid })

export async function updateExpense(_prev: unknown, formData: FormData): Promise<ActionResult<null>> {
  return runAction(async () => {
    const raw = formObject(formData)
    const input = expenseUpdateSchema.parse({ ...raw, preferredMethod: raw.preferredMethod || undefined })
    await assertWeddingEditor(input.weddingId)
    const supabase = await createClient()
    const { error } = await supabase
      .from("expenses")
      .update({
        category_id: input.categoryId,
        event_id: input.eventId,
        title: input.title,
        vendor_name: input.vendorName,
        amount: toDbAmount(input.amount),
        expense_date: input.expenseDate,
        due_date: input.dueDate,
        preferred_method: input.preferredMethod ?? null,
        notes: input.notes,
      })
      .eq("id", input.id)
      .eq("wedding_id", input.weddingId)
    if (error) return dbFail(error)
    refresh()
    return ok(null, "Expense saved.")
  })
}

export async function setExpenseCancelled(_prev: unknown, formData: FormData): Promise<ActionResult<null>> {
  return runAction(async () => {
    const input = idSchema.extend({ cancel: z.enum(["true", "false"]) }).parse(formObject(formData))
    await assertWeddingEditor(input.weddingId)
    const supabase = await createClient()
    const { error } = await supabase
      .from("expenses")
      .update({ cancelled_at: input.cancel === "true" ? new Date().toISOString() : null })
      .eq("id", input.id)
      .eq("wedding_id", input.weddingId)
    if (error) return dbFail(error)
    refresh()
    return ok(null, input.cancel === "true" ? "Expense marked as cancelled." : "Expense restored.")
  })
}

export async function deleteExpense(_prev: unknown, formData: FormData): Promise<ActionResult<null>> {
  return runAction(async () => {
    const input = idSchema.parse(formObject(formData))
    await assertWeddingEditor(input.weddingId)
    const supabase = await createClient()
    const { error } = await supabase.from("expenses").delete().eq("id", input.id).eq("wedding_id", input.weddingId)
    if (error) return dbFail(error)
    refresh()
    return ok(null, "Expense deleted.")
  })
}

// ---------------------------------------------------------------------------
// Payments
// ---------------------------------------------------------------------------

const paymentSchema = z.object({
  weddingId: uuid,
  target: z.string().regex(/^(booking|expense):[0-9a-f-]{36}$/i, "Choose what this payment is for."),
  direction: z.enum(["payment", "refund"]).default("payment"),
  amount: money("Amount"),
  paymentDate: requiredDate("Payment date"),
  method,
  payeeType: z.enum(["vendor", "planner", "other"]).default("vendor"),
  payeeName: optionalText(160),
  reference: optionalText(120),
  notes: optionalText(2000),
})

export async function recordPayment(_prev: unknown, formData: FormData): Promise<ActionResult<null>> {
  return runAction(async () => {
    const input = paymentSchema.parse(formObject(formData))
    await assertWeddingEditor(input.weddingId)
    const [kind, targetId] = input.target.split(":") as ["booking" | "expense", string]
    const supabase = await createClient()
    const { error } = await supabase.from("payments").insert({
      wedding_id: input.weddingId,
      booking_id: kind === "booking" ? targetId : null,
      expense_id: kind === "expense" ? targetId : null,
      direction: input.direction,
      amount: toDbAmount(input.amount),
      payment_date: input.paymentDate,
      method: input.method,
      payee_type: input.payeeType,
      payee_name: input.payeeName,
      reference: input.reference,
      notes: input.notes,
    })
    if (error) return dbFail(error)
    refresh()
    return ok(null, input.direction === "refund" ? "Refund recorded." : "Payment recorded.")
  })
}

export async function cancelPayment(_prev: unknown, formData: FormData): Promise<ActionResult<null>> {
  return runAction(async () => {
    const input = idSchema.parse(formObject(formData))
    await assertWeddingEditor(input.weddingId)
    const supabase = await createClient()
    const { error } = await supabase
      .from("payments")
      .update({ status: "cancelled" })
      .eq("id", input.id)
      .eq("wedding_id", input.weddingId)
    if (error) return dbFail(error)
    refresh()
    return ok(null, "Payment cancelled. It stays in your history for the record.")
  })
}
