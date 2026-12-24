import type { Database } from "@/lib/supabase/database.types"

type Enums = Database["public"]["Enums"]

export const EVENT_TYPE_LABELS: Record<Enums["event_type"], string> = {
  engagement: "Engagement",
  dholki: "Dholki",
  mayun: "Mayun",
  mehndi: "Mehndi",
  baraat: "Baraat",
  nikah: "Nikah",
  walima: "Walima",
  reception: "Reception",
  custom: "Custom event",
}
export const EVENT_TYPES = Object.keys(EVENT_TYPE_LABELS) as Enums["event_type"][]

export const EVENT_STATUS_LABELS: Record<Enums["event_status"], string> = {
  draft: "Draft",
  planning: "Planning",
  confirmed: "Confirmed",
  completed: "Completed",
  cancelled: "Cancelled",
}

export const TIER_LABELS: Record<Enums["package_tier"], string> = {
  simple: "Simple",
  standard: "Standard",
  premium: "Premium",
  luxury: "Luxury",
}

export const UNIT_LABELS: Record<Enums["price_unit"], string> = {
  per_guest: "per guest",
  per_event: "per event",
  per_hour: "per hour",
  per_day: "per day",
  per_item: "per item",
  package: "package",
}

export const BOOKING_STATUS_LABELS: Record<Enums["booking_status"], string> = {
  enquiry: "Enquiry",
  quotation_sent: "Quotation sent",
  negotiation: "Negotiation",
  confirmed: "Confirmed",
  completed: "Completed",
  cancelled: "Cancelled",
}

export const PAYMENT_STATUS_LABELS: Record<string, string> = {
  unpaid: "Unpaid",
  partially_paid: "Partially paid",
  paid: "Paid",
  overdue: "Overdue",
  refunded: "Refunded",
  cancelled: "Cancelled",
}

export const PAYMENT_METHOD_LABELS: Record<Enums["payment_method"], string> = {
  cash: "Cash",
  bank_transfer: "Bank transfer",
  cheque: "Cheque",
  card: "Card",
  mobile_wallet: "Mobile wallet (JazzCash, Easypaisa…)",
  other: "Other",
}

export const PAYEE_TYPE_LABELS: Record<Enums["payee_type"], string> = {
  vendor: "Vendor",
  planner: "Wedding planner",
  other: "Other",
}

export const INSTALMENT_KIND_LABELS: Record<Enums["instalment_kind"], string> = {
  deposit: "Deposit",
  instalment: "Instalment",
  final: "Final balance",
}

export const TASK_STATUS_LABELS: Record<Enums["task_status"], string> = {
  todo: "To do",
  in_progress: "In progress",
  done: "Done",
}

export const TASK_PRIORITY_LABELS: Record<Enums["task_priority"], string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
}

export const MEMBER_ROLE_LABELS: Record<Enums["member_role"], string> = {
  owner: "Owner",
  editor: "Can edit",
  viewer: "View only",
}

export const BUSINESS_STATUS_LABELS: Record<Enums["business_status"], string> = {
  pending: "Pending review",
  approved: "Approved",
  rejected: "Rejected",
  suspended: "Suspended",
}
