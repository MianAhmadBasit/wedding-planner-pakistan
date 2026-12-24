import "server-only"

import { createClient } from "@/lib/supabase/server"

export async function getCities() {
  const supabase = await createClient()
  const { data } = await supabase
    .from("cities")
    .select("id, name, slug, is_fallback")
    .eq("is_active", true)
    .order("sort_order")
  return data ?? []
}

export async function getWedding(weddingId: string) {
  const supabase = await createClient()
  const { data } = await supabase
    .from("weddings")
    .select("*, city:cities(id, name, is_fallback)")
    .eq("id", weddingId)
    .maybeSingle()
  return data
}

export async function getMyWeddings(userId: string) {
  const supabase = await createClient()
  const { data } = await supabase
    .from("wedding_members")
    .select("member_role, wedding:weddings(id, title, wedding_date, date_is_approximate, guest_count, total_budget, status, city:cities(name), custom_city_name)")
    .eq("user_id", userId)
  return (data ?? []).filter((m) => m.wedding !== null)
}

export async function getFinancialSummary(weddingId: string) {
  const supabase = await createClient()
  const { data } = await supabase.rpc("wedding_financial_summary", { p_wedding_id: weddingId })
  return data?.[0] ?? null
}

export async function getCategorySummary(weddingId: string) {
  const supabase = await createClient()
  const { data } = await supabase.rpc("wedding_category_summary", { p_wedding_id: weddingId })
  return data ?? []
}

export async function getEventSummary(weddingId: string) {
  const supabase = await createClient()
  const { data } = await supabase.rpc("wedding_event_summary", { p_wedding_id: weddingId })
  return data ?? []
}

export async function getPaymentsDue(weddingId: string, days = 60) {
  const supabase = await createClient()
  const { data } = await supabase.rpc("wedding_payments_due", { p_wedding_id: weddingId, p_days: days })
  return data ?? []
}

export async function getEvents(weddingId: string) {
  const supabase = await createClient()
  const { data } = await supabase.from("events").select("*").eq("wedding_id", weddingId).order("sort_order")
  return data ?? []
}

export async function getBudgetCategories(weddingId: string) {
  const supabase = await createClient()
  const { data } = await supabase
    .from("budget_categories")
    .select("id, name, service_category_id, category_type, sort_order")
    .eq("wedding_id", weddingId)
    .order("sort_order")
  return data ?? []
}

export async function getMembers(weddingId: string) {
  const supabase = await createClient()
  const { data: members } = await supabase
    .from("wedding_members")
    .select("id, user_id, member_role, invited_at")
    .eq("wedding_id", weddingId)
  const ids = (members ?? []).map((m) => m.user_id)
  const { data: profiles } = ids.length
    ? await supabase.from("profiles").select("id, full_name").in("id", ids)
    : { data: [] as { id: string; full_name: string | null }[] }
  const names = new Map((profiles ?? []).map((p) => [p.id, p.full_name]))
  return (members ?? []).map((m) => ({ ...m, fullName: names.get(m.user_id) ?? null }))
}

export async function getRecentActivity(weddingId: string, limit = 8) {
  const supabase = await createClient()
  const { data } = await supabase
    .from("activity_logs")
    .select("id, action, entity_type, summary, created_at")
    .eq("wedding_id", weddingId)
    .order("created_at", { ascending: false })
    .limit(limit)
  return data ?? []
}
