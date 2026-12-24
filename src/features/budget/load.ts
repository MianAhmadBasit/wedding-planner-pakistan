import "server-only"

import type { EngineCategory, EngineEvent, EnginePrice, EstimateInput, Tier } from "@/features/budget/engine"
import { TIERS } from "@/features/budget/engine"
import { toPaisa } from "@/lib/money"
import { createClient } from "@/lib/supabase/server"

/** Reference data shared by the in-app and public calculators. Always read from the database. */
export async function loadReferenceData(cityIds: (string | null)[]) {
  const supabase = await createClient()
  const [{ data: categories }, { data: cities }, { data: settings }] = await Promise.all([
    supabase
      .from("service_categories")
      .select("id, key, name, applies_per_event, is_optional, is_contingency, sort_order")
      .eq("is_active", true)
      .is("parent_id", null)
      .order("sort_order"),
    supabase.from("cities").select("id, name, is_fallback").eq("is_active", true).order("sort_order"),
    supabase.from("platform_settings").select("key, value").in("key", ["contingency_default_pct", "estimate_rounding_paisa"]),
  ])
  const fallbackCityId = (cities ?? []).find((c) => c.is_fallback)?.id ?? null
  const ids = [...new Set([...cityIds.filter((v): v is string => Boolean(v)), ...(fallbackCityId ? [fallbackCityId] : [])])]
  const { data: prices } = ids.length
    ? await supabase
        .from("price_estimates")
        .select("id, category_id, city_id, package_tier, unit, low_amount, typical_amount, high_amount, is_verified")
        .eq("is_active", true)
        .in("city_id", ids)
    : { data: [] }

  const setting = (key: string, fallback: number) => {
    const raw = settings?.find((s) => s.key === key)?.value
    const n = typeof raw === "number" ? raw : Number(raw)
    return Number.isFinite(n) ? n : fallback
  }

  const engineCategories: EngineCategory[] = (categories ?? []).map((c) => ({
    id: c.id,
    key: c.key,
    name: c.name,
    appliesPerEvent: c.applies_per_event,
    isOptional: c.is_optional,
    isContingency: c.is_contingency,
  }))
  const enginePrices: EnginePrice[] = (prices ?? []).map((p) => ({
    id: p.id,
    categoryId: p.category_id,
    cityId: p.city_id,
    tier: p.package_tier,
    unit: p.unit,
    low: toPaisa(p.low_amount),
    typical: toPaisa(p.typical_amount),
    high: toPaisa(p.high_amount),
    isVerified: p.is_verified,
  }))

  return {
    cities: cities ?? [],
    fallbackCityId,
    categories: engineCategories,
    prices: enginePrices,
    defaultContingencyPct: setting("contingency_default_pct", 10),
    roundingPaisa: BigInt(Math.max(1, Math.round(setting("estimate_rounding_paisa", 100000)))),
  }
}

export type CalculatorOptions = {
  tier: Tier
  contingencyPct: number
  priorityIds: string[]
  excludedIds: string[]
}

export function parseCalculatorOptions(
  sp: Record<string, string | string[] | undefined>,
  defaults: { tier: Tier; contingencyPct: number },
): CalculatorOptions {
  const one = (k: string) => (Array.isArray(sp[k]) ? sp[k]![0] : (sp[k] as string | undefined))
  const many = (k: string) => {
    const v = sp[k]
    return (Array.isArray(v) ? v : v ? [v] : []).filter((x) => /^[0-9a-f-]{36}$/i.test(x))
  }
  const tierRaw = one("tier")
  const tier = (TIERS as readonly string[]).includes(tierRaw ?? "") ? (tierRaw as Tier) : defaults.tier
  const c = Number(one("contingency"))
  const contingencyPct = one("contingency") !== undefined && Number.isFinite(c) ? Math.min(25, Math.max(0, Math.round(c * 100) / 100)) : defaults.contingencyPct
  return { tier, contingencyPct, priorityIds: many("priority"), excludedIds: many("exclude") }
}

/** Build the engine input for a wedding from database records only. */
export async function loadWeddingEstimateInput(weddingId: string, options: Partial<CalculatorOptions> = {}) {
  const supabase = await createClient()
  const [{ data: wedding }, { data: events }, { data: budgetCategories }] = await Promise.all([
    supabase
      .from("weddings")
      .select("id, title, city_id, guest_count, total_budget, style, contingency_pct")
      .eq("id", weddingId)
      .maybeSingle(),
    supabase
      .from("events")
      .select("id, title, guest_count, status")
      .eq("wedding_id", weddingId)
      .neq("status", "cancelled")
      .order("sort_order"),
    supabase
      .from("budget_categories")
      .select("id, service_category_id, is_priority")
      .eq("wedding_id", weddingId),
  ])
  if (!wedding) return null

  const ref = await loadReferenceData([wedding.city_id])
  const engineEvents: EngineEvent[] = (events ?? []).map((e) => ({
    key: e.id,
    title: e.title,
    guestCount: e.guest_count ?? wedding.guest_count,
  }))
  const byService = new Map((budgetCategories ?? []).filter((b) => b.service_category_id).map((b) => [b.service_category_id!, b]))
  const storedPriorities = (budgetCategories ?? [])
    .filter((b) => b.is_priority && b.service_category_id)
    .map((b) => b.service_category_id!)

  const tier = options.tier ?? wedding.style
  const contingencyPct =
    options.contingencyPct ?? (wedding.contingency_pct !== null ? Number(wedding.contingency_pct) : ref.defaultContingencyPct)

  const input: EstimateInput = {
    totalBudget: toPaisa(wedding.total_budget),
    guestCount: wedding.guest_count,
    events: engineEvents,
    tier,
    cityId: wedding.city_id,
    fallbackCityId: ref.fallbackCityId,
    categories: ref.categories,
    prices: ref.prices,
    priorityCategoryIds: options.priorityIds ?? storedPriorities,
    excludedCategoryIds: options.excludedIds ?? [],
    contingencyPct,
    roundingPaisa: ref.roundingPaisa,
  }
  return { wedding, input, ref, budgetCategoryByService: byService, cityName: ref.cities.find((c) => c.id === wedding.city_id)?.name ?? null }
}
