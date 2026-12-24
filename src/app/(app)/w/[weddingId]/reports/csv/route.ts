import { getWeddingAccess } from "@/lib/authz"
import { PAISA_PER_RUPEE, toPaisa } from "@/lib/money"
import { createClient } from "@/lib/supabase/server"

/** Plain rupee amount with paisa, e.g. 250000.00 — easy to sum in Excel. */
function amount(v: number | null | undefined): string {
  if (v === null || v === undefined) return ""
  const p = toPaisa(v)
  const neg = p < 0n
  const abs = neg ? -p : p
  return `${neg ? "-" : ""}${abs / PAISA_PER_RUPEE}.${(abs % PAISA_PER_RUPEE).toString().padStart(2, "0")}`
}

/** CSV cell with formula-injection protection. */
function cell(v: unknown): string {
  let s = v === null || v === undefined ? "" : String(v)
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

function toCsv(header: string[], rows: unknown[][]): string {
  return "\uFEFF" + [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n"
}

export async function GET(request: Request, ctx: RouteContext<"/w/[weddingId]/reports/csv">) {
  const { weddingId } = await ctx.params
  const access = await getWeddingAccess(weddingId)
  if (!access) return new Response("Not found", { status: 404 })

  const type = new URL(request.url).searchParams.get("type") ?? "categories"
  const supabase = await createClient()
  let csv: string

  switch (type) {
    case "summary": {
      const { data } = await supabase.rpc("wedding_financial_summary", { p_wedding_id: weddingId })
      const s = data?.[0]
      csv = toCsv(
        ["Metric", "Amount (PKR)"],
        s
          ? [
              ["Total budget", amount(s.total_budget)],
              ["Estimated total", amount(s.estimated_total)],
              ["Planned", amount(s.planned_total)],
              ["Confirmed bookings", amount(s.committed_total)],
              ["Actual expenses", amount(s.actual_expense_total)],
              ["Paid", amount(s.paid_total)],
              ["Outstanding", amount(s.outstanding_total)],
              ["Projected spend", amount(s.projected_total)],
              ["Remaining budget", amount(s.remaining_budget)],
              ["Health", s.health],
            ]
          : [],
      )
      break
    }
    case "events": {
      const { data } = await supabase.rpc("wedding_event_summary", { p_wedding_id: weddingId })
      csv = toCsv(
        ["Event", "Type", "Starts (UTC)", "Status", "Guests", "Event budget", "Booked", "Spent", "Paid"],
        (data ?? []).map((e) => [e.title, e.event_type, e.starts_at, e.status, e.guest_count, amount(e.event_budget), amount(e.committed), amount(e.actual), amount(e.paid)]),
      )
      break
    }
    case "bookings": {
      const { data } = await supabase.from("booking_balances").select("*").eq("wedding_id", weddingId).order("vendor_name")
      csv = toCsv(
        ["Vendor", "Service", "Status", "Agreed", "Paid", "Balance", "Next due"],
        (data ?? []).map((b) => [b.vendor_name, b.title, b.status, amount(b.agreed_amount), amount(b.net_paid), amount(b.balance), b.first_due]),
      )
      break
    }
    case "payments": {
      const { data } = await supabase
        .from("payments")
        .select("payment_date, direction, amount, method, payee_type, payee_name, reference, status, notes, booking_id, expense_id")
        .eq("wedding_id", weddingId)
        .order("payment_date")
      csv = toCsv(
        ["Date", "Type", "Amount", "Method", "Payee type", "Payee", "Reference", "Status", "For", "Notes"],
        (data ?? []).map((p) => [p.payment_date, p.direction, amount(p.amount), p.method, p.payee_type, p.payee_name, p.reference, p.status, p.booking_id ? "booking" : "expense", p.notes]),
      )
      break
    }
    case "expenses": {
      const { data } = await supabase.from("expense_balances").select("*").eq("wedding_id", weddingId).order("title")
      csv = toCsv(
        ["Expense", "Amount", "Paid", "Balance", "Due date", "Status"],
        (data ?? []).map((e) => [e.title, amount(e.amount), amount(e.net_paid), amount(e.balance), e.due_date, e.payment_status]),
      )
      break
    }
    default: {
      const { data } = await supabase.rpc("wedding_category_summary", { p_wedding_id: weddingId })
      csv = toCsv(
        ["Category", "Estimated", "Planned", "Booked", "Spent", "Paid", "Outstanding", "Projected"],
        (data ?? []).map((c) => [c.name, amount(c.estimated), amount(c.planned), amount(c.committed), amount(c.actual), amount(c.paid), amount(c.outstanding), amount(c.projected)]),
      )
    }
  }

  const safeType = ["summary", "events", "bookings", "payments", "expenses"].includes(type) ? type : "categories"
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="wedding-${safeType}.csv"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  })
}
