/**
 * Wedding budget estimate engine (pure, deterministic, bigint paisa).
 *
 * Used by the public calculator preview (client) and by the server when saving
 * an estimate snapshot. The server ALWAYS recomputes from database price
 * records; totals from the browser are never trusted.
 *
 * Rules (see docs/PRICING_DATA.md):
 *  - Price lookup: active record for (category, selected city, tier); if the city
 *    has none, fall back to the "Other / custom city" record and flag it.
 *  - per_guest: rate × guests (× each event when the category repeats per event)
 *  - per_event: rate × number of events (or once when the category is wedding-wide)
 *  - per_hour / per_day / per_item: rate × user quantity (× events when repeating)
 *  - package: rate once per wedding
 *  - Each line is rounded half-up to the rounding unit.
 *  - Contingency = subtotal × contingency %.
 *  - The budget is never increased. When over budget, the suggested allocation
 *    scales non-priority lines down to fit and practical alternatives are listed.
 */

import {
  applyBasisPoints,
  floorToUnit,
  percentToBasisPoints,
  roundToUnit,
  sumPaisa,
  type Paisa,
} from "@/lib/money"

export const TIERS = ["simple", "standard", "premium", "luxury"] as const
export type Tier = (typeof TIERS)[number]
export type PriceUnit = "per_guest" | "per_event" | "per_hour" | "per_day" | "per_item" | "package"

export interface EngineCategory {
  /** service_categories.id */
  id: string
  key: string
  name: string
  appliesPerEvent: boolean
  isOptional: boolean
  isContingency: boolean
}

export interface EnginePrice {
  id: string
  categoryId: string
  cityId: string
  tier: Tier
  unit: PriceUnit
  low: Paisa
  typical: Paisa
  high: Paisa
  isVerified: boolean
}

export interface EngineEvent {
  key: string
  title: string
  guestCount: number
}

export interface EstimateInput {
  totalBudget: Paisa
  guestCount: number
  events: EngineEvent[]
  tier: Tier
  cityId: string | null
  fallbackCityId: string | null
  categories: EngineCategory[]
  /** Active price records for the selected city AND the fallback city, all tiers. */
  prices: EnginePrice[]
  excludedCategoryIds?: string[]
  priorityCategoryIds?: string[]
  /** Quantity for per_hour / per_day / per_item units, keyed by category id. */
  quantities?: Record<string, number>
  /** 0–25, up to two decimals. */
  contingencyPct: number
  roundingPaisa: Paisa
}

export interface Range {
  low: Paisa
  typical: Paisa
  high: Paisa
}

export type LineStatus = "priced" | "no_price" | "excluded" | "contingency"

export interface EstimateLine {
  categoryId: string
  key: string
  name: string
  status: LineStatus
  isPriority: boolean
  isOptional: boolean
  priceId: string | null
  unit: PriceUnit | null
  rate: Range | null
  quantity: number
  quantityLabel: string
  amount: Range
  usedFallbackCity: boolean
  isVerified: boolean
  /** typical amount split by event key; "wedding" for wedding-wide costs */
  byEvent: Record<string, Paisa>
}

export interface Alternative {
  kind: "reduce_guests" | "lower_tier" | "remove_category" | "reduce_category_tier"
  title: string
  detail: string
  savings: Paisa
  closesGap: boolean
}

export interface EstimateResult {
  lines: EstimateLine[]
  subtotal: Range
  contingency: Range
  total: Range
  contingencyBasisPoints: number
  costPerGuest: Paisa | null
  byEvent: { key: string; title: string; typical: Paisa }[]
  weddingWideTypical: Paisa
  budget: Paisa
  /** budget − typical total (negative when over) */
  difference: Paisa
  status: "within_budget" | "over_budget"
  suggestedAllocation: Record<string, Paisa>
  unallocated: Paisa
  alternatives: Alternative[]
  warnings: string[]
}

const ZERO: Range = { low: 0n, typical: 0n, high: 0n }

function addRange(a: Range, b: Range): Range {
  return { low: a.low + b.low, typical: a.typical + b.typical, high: a.high + b.high }
}

function lowerTier(tier: Tier): Tier | null {
  const i = TIERS.indexOf(tier)
  return i > 0 ? TIERS[i - 1] : null
}

function findPrice(input: EstimateInput, categoryId: string, tier: Tier): { price: EnginePrice; fallback: boolean } | null {
  const own = input.cityId
    ? input.prices.find((p) => p.categoryId === categoryId && p.cityId === input.cityId && p.tier === tier)
    : undefined
  if (own) return { price: own, fallback: false }
  if (input.fallbackCityId) {
    const fb = input.prices.find((p) => p.categoryId === categoryId && p.cityId === input.fallbackCityId && p.tier === tier)
    if (fb) return { price: fb, fallback: input.cityId !== input.fallbackCityId }
  }
  return null
}

function quantityFor(
  unit: PriceUnit,
  category: EngineCategory,
  input: EstimateInput,
  events: EngineEvent[],
): { quantity: number; label: string; perEvent: { key: string; qty: number }[] | null } {
  const userQty = Math.max(0, Math.floor(input.quantities?.[category.id] ?? 1))
  switch (unit) {
    case "per_guest":
      if (category.appliesPerEvent) {
        const per = events.map((e) => ({ key: e.key, qty: e.guestCount }))
        const total = per.reduce((s, p) => s + p.qty, 0)
        return { quantity: total, label: `${total.toLocaleString("en-US")} guest-servings across ${events.length} event(s)`, perEvent: per }
      }
      return { quantity: input.guestCount, label: `${input.guestCount.toLocaleString("en-US")} guests`, perEvent: null }
    case "per_event":
      if (category.appliesPerEvent) {
        return { quantity: events.length, label: `${events.length} event(s)`, perEvent: events.map((e) => ({ key: e.key, qty: 1 })) }
      }
      return { quantity: 1, label: "1 event", perEvent: null }
    case "per_hour":
    case "per_day":
    case "per_item": {
      const noun = unit === "per_hour" ? "hour(s)" : unit === "per_day" ? "day(s)" : "item(s)"
      if (category.appliesPerEvent) {
        return {
          quantity: userQty * events.length,
          label: `${userQty} ${noun} × ${events.length} event(s)`,
          perEvent: events.map((e) => ({ key: e.key, qty: userQty })),
        }
      }
      return { quantity: userQty, label: `${userQty} ${noun}`, perEvent: null }
    }
    case "package":
      return { quantity: 1, label: "1 package", perEvent: null }
  }
}

/** Core calculation without alternatives (used recursively for tier comparisons). */
function computeLines(input: EstimateInput, tierOverride?: Partial<Record<string, Tier>>) {
  const excluded = new Set(input.excludedCategoryIds ?? [])
  const priorities = new Set(input.priorityCategoryIds ?? [])
  // With no events defined, treat the wedding as a single event.
  const events: EngineEvent[] =
    input.events.length > 0 ? input.events : [{ key: "wedding-day", title: "Wedding", guestCount: input.guestCount }]
  const unit = input.roundingPaisa

  const lines: EstimateLine[] = []
  for (const category of input.categories) {
    const base: Omit<EstimateLine, "status" | "amount"> = {
      categoryId: category.id,
      key: category.key,
      name: category.name,
      isPriority: priorities.has(category.id),
      isOptional: category.isOptional,
      priceId: null,
      unit: null,
      rate: null,
      quantity: 0,
      quantityLabel: "",
      usedFallbackCity: false,
      isVerified: false,
      byEvent: {},
    }
    if (excluded.has(category.id)) {
      lines.push({ ...base, status: "excluded", amount: ZERO })
      continue
    }
    if (category.isContingency) {
      lines.push({ ...base, status: "contingency", amount: ZERO }) // filled after subtotal
      continue
    }
    const tier = tierOverride?.[category.id] ?? input.tier
    const found = findPrice(input, category.id, tier)
    if (!found) {
      lines.push({ ...base, status: "no_price", amount: ZERO })
      continue
    }
    const { price, fallback } = found
    const q = quantityFor(price.unit, category, input, events)
    const qty = BigInt(q.quantity)
    const amount: Range = {
      low: roundToUnit(price.low * qty, unit),
      typical: roundToUnit(price.typical * qty, unit),
      high: roundToUnit(price.high * qty, unit),
    }
    const byEvent: Record<string, Paisa> = {}
    if (q.perEvent && q.quantity > 0) {
      // Split the rounded typical amount across events; last event absorbs rounding.
      let allocated = 0n
      q.perEvent.forEach((p, i) => {
        const share =
          i === q.perEvent!.length - 1 ? amount.typical - allocated : (amount.typical * BigInt(p.qty)) / qty
        byEvent[p.key] = (byEvent[p.key] ?? 0n) + share
        allocated += share
      })
    } else {
      byEvent["wedding"] = amount.typical
    }
    lines.push({
      ...base,
      status: "priced",
      priceId: price.id,
      unit: price.unit,
      rate: { low: price.low, typical: price.typical, high: price.high },
      quantity: q.quantity,
      quantityLabel: q.label,
      amount,
      usedFallbackCity: fallback,
      isVerified: price.isVerified,
      byEvent,
    })
  }

  const subtotal = lines.reduce((acc, l) => addRange(acc, l.amount), ZERO)
  const bp = percentToBasisPoints(Math.min(25, Math.max(0, input.contingencyPct)))
  const contingency: Range = {
    low: roundToUnit(applyBasisPoints(subtotal.low, bp), unit),
    typical: roundToUnit(applyBasisPoints(subtotal.typical, bp), unit),
    high: roundToUnit(applyBasisPoints(subtotal.high, bp), unit),
  }
  const contLine = lines.find((l) => l.status === "contingency")
  if (contLine) {
    contLine.amount = contingency
    contLine.quantityLabel = `${(bp / 100).toFixed(bp % 100 === 0 ? 0 : 2)}% of estimate`
    contLine.byEvent = { wedding: contingency.typical }
  }
  // If the contingency category was excluded, no reserve is added.
  const effectiveContingency = contLine ? contingency : ZERO
  const total = addRange(subtotal, effectiveContingency)
  return { lines, subtotal, contingency: effectiveContingency, total, bp, events }
}

export function estimate(input: EstimateInput): EstimateResult {
  const { lines, subtotal, contingency, total, bp, events } = computeLines(input)
  const budget = input.totalBudget
  const difference = budget - total.typical
  const status = difference >= 0n ? "within_budget" : "over_budget"

  // Event-wise split
  const byEvent = events.map((e) => ({
    key: e.key,
    title: e.title,
    typical: sumPaisa(lines.map((l) => l.byEvent[e.key] ?? 0n)),
  }))
  const weddingWideTypical = sumPaisa(lines.map((l) => l.byEvent["wedding"] ?? 0n))

  const costPerGuest = input.guestCount > 0 ? total.typical / BigInt(input.guestCount) : null

  // Suggested allocation — never exceeds the budget.
  const suggestedAllocation: Record<string, Paisa> = {}
  const allocatable = lines.filter((l) => l.status === "priced" || l.status === "contingency")
  if (status === "within_budget") {
    for (const l of allocatable) suggestedAllocation[l.categoryId] = l.amount.typical
  } else {
    const priorityTotal = sumPaisa(allocatable.filter((l) => l.isPriority).map((l) => l.amount.typical))
    const otherTotal = sumPaisa(allocatable.filter((l) => !l.isPriority).map((l) => l.amount.typical))
    const keepPriorities = priorityTotal <= budget && otherTotal > 0n
    for (const l of allocatable) {
      let value: Paisa
      if (keepPriorities) {
        value = l.isPriority ? l.amount.typical : (l.amount.typical * (budget - priorityTotal)) / otherTotal
      } else {
        value = total.typical > 0n ? (l.amount.typical * budget) / total.typical : 0n
      }
      suggestedAllocation[l.categoryId] = floorToUnit(value, input.roundingPaisa)
    }
  }
  const unallocated = budget - sumPaisa(Object.values(suggestedAllocation))

  const alternatives = status === "over_budget" ? buildAlternatives(input, lines, total, bp, -difference) : []

  const warnings: string[] = []
  const missing = lines.filter((l) => l.status === "no_price")
  if (missing.length > 0) {
    warnings.push(
      `No indicative price is available for: ${missing.map((l) => l.name).join(", ")}. Enter your own amount for these categories.`,
    )
  }
  if (lines.some((l) => l.usedFallbackCity)) {
    warnings.push("Some prices for your city are not available yet, so a general estimate (\"Other / custom city\") was used.")
  }
  if (lines.some((l) => l.status === "priced" && !l.isVerified)) {
    warnings.push("Some figures are sample data that has not yet been verified by our team.")
  }
  if (input.guestCount === 0) warnings.push("Add a guest count to estimate food and other per-guest costs.")

  return {
    lines,
    subtotal,
    contingency,
    total,
    contingencyBasisPoints: bp,
    costPerGuest,
    byEvent,
    weddingWideTypical,
    budget,
    difference,
    status,
    suggestedAllocation,
    unallocated,
    alternatives,
    warnings,
  }
}

function buildAlternatives(
  input: EstimateInput,
  lines: EstimateLine[],
  total: Range,
  bp: number,
  gap: Paisa,
): Alternative[] {
  const out: Alternative[] = []
  const withReserve = (v: Paisa) => v + applyBasisPoints(v, bp)
  const hasReserve = lines.some((l) => l.status === "contingency")
  const reserveAware = (v: Paisa) => (hasReserve ? withReserve(v) : v)

  // 1) Reduce guest count
  const perHead = sumPaisa(
    lines
      .filter((l) => l.status === "priced" && l.unit === "per_guest" && l.rate)
      .map((l) => {
        const cat = input.categories.find((c) => c.id === l.categoryId)
        const events = Math.max(1, input.events.length)
        return l.rate!.typical * BigInt(cat?.appliesPerEvent ? events : 1)
      }),
  )
  if (perHead > 0n && input.guestCount > 0) {
    const perHeadWithReserve = reserveAware(perHead)
    const needed = Number((gap + perHeadWithReserve - 1n) / perHeadWithReserve)
    if (needed < input.guestCount) {
      const savings = perHeadWithReserve * BigInt(needed)
      out.push({
        kind: "reduce_guests",
        title: `Reduce guests by about ${needed.toLocaleString("en-US")}`,
        detail: `Around ${(input.guestCount - needed).toLocaleString("en-US")} guests instead of ${input.guestCount.toLocaleString("en-US")} would fit food and other per-guest costs within your budget.`,
        savings,
        closesGap: savings >= gap,
      })
    } else {
      const savings = perHeadWithReserve * BigInt(Math.floor(input.guestCount * 0.2))
      if (savings > 0n) {
        out.push({
          kind: "reduce_guests",
          title: "Reduce guests by 20%",
          detail: "Fewer guests lowers food and per-guest costs, but would not close the gap on its own.",
          savings,
          closesGap: false,
        })
      }
    }
  }

  // 2) Lower package tier overall
  const lower = lowerTier(input.tier)
  if (lower) {
    const alt = computeLines({ ...input, tier: lower })
    const savings = total.typical - alt.total.typical
    if (savings > 0n) {
      out.push({
        kind: "lower_tier",
        title: `Choose "${lower}" packages instead of "${input.tier}"`,
        detail: `Selecting the ${lower} tier across services lowers the indicative total to about the amount shown.`,
        savings,
        closesGap: savings >= gap,
      })
    }
  }

  // 3) Reduce decor scope (decor at a lower tier)
  const decor = lines.find((l) => l.key === "decor" && l.status === "priced" && !l.isPriority)
  if (decor && lower) {
    const alt = computeLines({ ...input }, { [decor.categoryId]: lower })
    const savings = total.typical - alt.total.typical
    if (savings > 0n) {
      out.push({
        kind: "reduce_category_tier",
        title: "Reduce decor scope",
        detail: `Simpler (${lower}) decor for each event.`,
        savings,
        closesGap: savings >= gap,
      })
    }
  }

  // 4) Remove optional, non-priority services
  for (const l of lines) {
    if (l.status !== "priced" || !l.isOptional || l.isPriority || l.amount.typical === 0n) continue
    const savings = reserveAware(l.amount.typical)
    out.push({
      kind: "remove_category",
      title: `Skip or reduce: ${l.name}`,
      detail: "Only if it suits your family — you decide what matters for your wedding.",
      savings,
      closesGap: savings >= gap,
    })
  }

  return out.sort((a, b) => (b.savings > a.savings ? 1 : b.savings < a.savings ? -1 : 0))
}
