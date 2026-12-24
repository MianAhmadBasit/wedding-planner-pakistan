import { describe, expect, it } from "vitest"

import { estimate, type EngineCategory, type EnginePrice, type EstimateInput } from "@/features/budget/engine"
import { rupees, sumPaisa } from "@/lib/money"

const LAHORE = "city-lahore"
const OTHER = "city-other"
const SIALKOT = "city-sialkot"

const categories: EngineCategory[] = [
  { id: "venue", key: "venue", name: "Venue", appliesPerEvent: true, isOptional: false, isContingency: false },
  { id: "catering", key: "catering", name: "Catering", appliesPerEvent: true, isOptional: false, isContingency: false },
  { id: "decor", key: "decor", name: "Decor", appliesPerEvent: true, isOptional: false, isContingency: false },
  { id: "invitations", key: "invitations", name: "Invitations", appliesPerEvent: false, isOptional: false, isContingency: false },
  { id: "bridal", key: "bridal_clothing", name: "Bridal clothing", appliesPerEvent: false, isOptional: false, isContingency: false },
  { id: "music", key: "music", name: "Music", appliesPerEvent: true, isOptional: true, isContingency: false },
  { id: "dj_hours", key: "dj_hours", name: "DJ hours", appliesPerEvent: false, isOptional: true, isContingency: false },
  { id: "contingency", key: "contingency", name: "Contingency", appliesPerEvent: false, isOptional: false, isContingency: true },
]

function price(id: string, categoryId: string, cityId: string, tier: EnginePrice["tier"], unit: EnginePrice["unit"], typicalPkr: number): EnginePrice {
  return {
    id,
    categoryId,
    cityId,
    tier,
    unit,
    low: rupees(Math.round(typicalPkr * 0.75)),
    typical: rupees(typicalPkr),
    high: rupees(Math.round(typicalPkr * 1.35)),
    isVerified: false,
  }
}

const prices: EnginePrice[] = [
  price("p1", "venue", LAHORE, "standard", "per_event", 300_000),
  price("p2", "catering", LAHORE, "standard", "per_guest", 2_000),
  price("p3", "decor", LAHORE, "standard", "per_event", 150_000),
  price("p4", "invitations", LAHORE, "standard", "per_guest", 150),
  price("p5", "bridal", LAHORE, "standard", "package", 350_000),
  price("p6", "music", LAHORE, "standard", "per_event", 60_000),
  price("p7", "dj_hours", LAHORE, "standard", "per_hour", 10_000),
  // lower tier for alternatives
  price("s1", "venue", LAHORE, "simple", "per_event", 150_000),
  price("s2", "catering", LAHORE, "simple", "per_guest", 1_200),
  price("s3", "decor", LAHORE, "simple", "per_event", 60_000),
  price("s4", "invitations", LAHORE, "simple", "per_guest", 80),
  price("s5", "bridal", LAHORE, "simple", "package", 150_000),
  price("s6", "music", LAHORE, "simple", "per_event", 25_000),
  // fallback city
  price("o1", "venue", OTHER, "standard", "per_event", 250_000),
]

function input(overrides: Partial<EstimateInput> = {}): EstimateInput {
  return {
    totalBudget: rupees(10_000_000),
    guestCount: 300,
    events: [
      { key: "mehndi", title: "Mehndi", guestCount: 200 },
      { key: "baraat", title: "Baraat", guestCount: 300 },
      { key: "walima", title: "Walima", guestCount: 300 },
    ],
    tier: "standard",
    cityId: LAHORE,
    fallbackCityId: OTHER,
    categories,
    prices,
    quantities: { dj_hours: 4 },
    contingencyPct: 10,
    roundingPaisa: rupees(1_000),
    ...overrides,
  }
}

const line = (r: ReturnType<typeof estimate>, id: string) => r.lines.find((l) => l.categoryId === id)!

describe("budget estimate engine", () => {
  it("multiplies per-guest catering by each event's guests", () => {
    const r = estimate(input())
    // (200 + 300 + 300) * 2,000
    expect(line(r, "catering").amount.typical).toBe(rupees(1_600_000))
    expect(line(r, "catering").byEvent).toEqual({
      mehndi: rupees(400_000),
      baraat: rupees(600_000),
      walima: rupees(600_000),
    })
  })

  it("charges per-event fixed costs once per event and packages once", () => {
    const r = estimate(input())
    expect(line(r, "venue").amount.typical).toBe(rupees(900_000))
    expect(line(r, "bridal").amount.typical).toBe(rupees(350_000))
    expect(line(r, "bridal").byEvent).toEqual({ wedding: rupees(350_000) })
  })

  it("uses wedding guest count for wedding-wide per-guest items", () => {
    const r = estimate(input())
    expect(line(r, "invitations").amount.typical).toBe(rupees(45_000)) // 300 * 150
  })

  it("uses user quantities for hourly units", () => {
    const r = estimate(input())
    expect(line(r, "dj_hours").amount.typical).toBe(rupees(40_000))
    expect(line(r, "dj_hours").quantityLabel).toContain("4 hour")
  })

  it("adds a contingency reserve on top of the subtotal", () => {
    const r = estimate(input())
    const subtotal = 900_000 + 1_600_000 + 450_000 + 45_000 + 350_000 + 180_000 + 40_000
    expect(r.subtotal.typical).toBe(rupees(subtotal))
    expect(r.contingency.typical).toBe(rupees(Math.round(subtotal * 0.1 / 1000) * 1000))
    expect(r.total.typical).toBe(r.subtotal.typical + r.contingency.typical)
    expect(line(r, "contingency").amount.typical).toBe(r.contingency.typical)
  })

  it("keeps low <= typical <= high for every line and the total", () => {
    const r = estimate(input())
    for (const l of r.lines) {
      expect(l.amount.low <= l.amount.typical && l.amount.typical <= l.amount.high).toBe(true)
    }
    expect(r.total.low <= r.total.typical && r.total.typical <= r.total.high).toBe(true)
  })

  it("event-wise split plus wedding-wide costs equals the total", () => {
    const r = estimate(input())
    const events = sumPaisa(r.byEvent.map((e) => e.typical))
    expect(events + r.weddingWideTypical).toBe(r.total.typical)
  })

  it("rounds each line to the rounding unit", () => {
    const r = estimate(input({ guestCount: 333, events: [{ key: "e", title: "E", guestCount: 333 }] }))
    for (const l of r.lines) expect(l.amount.typical % rupees(1_000)).toBe(0n)
  })

  it("computes cost per guest", () => {
    const r = estimate(input())
    expect(r.costPerGuest).toBe(r.total.typical / 300n)
    expect(estimate(input({ guestCount: 0 })).costPerGuest).toBeNull()
  })

  it("falls back to the 'other' city and flags it", () => {
    const r = estimate(input({ cityId: SIALKOT }))
    expect(line(r, "venue").usedFallbackCity).toBe(true)
    expect(line(r, "venue").amount.typical).toBe(rupees(750_000))
    expect(line(r, "catering").status).toBe("no_price")
    expect(r.warnings.join(" ")).toMatch(/general estimate/)
    expect(r.warnings.join(" ")).toMatch(/Catering/)
  })

  it("excluded categories cost nothing and excluding contingency removes the reserve", () => {
    const r = estimate(input({ excludedCategoryIds: ["music", "contingency"] }))
    expect(line(r, "music").status).toBe("excluded")
    expect(line(r, "music").amount.typical).toBe(0n)
    expect(r.contingency.typical).toBe(0n)
    expect(r.total.typical).toBe(r.subtotal.typical)
  })

  it("within budget: allocation equals the estimate and the rest is unallocated", () => {
    const r = estimate(input())
    expect(r.status).toBe("within_budget")
    expect(sumPaisa(Object.values(r.suggestedAllocation))).toBe(r.total.typical)
    expect(r.unallocated).toBe(r.budget - r.total.typical)
    expect(r.alternatives).toHaveLength(0)
  })

  it("over budget: never increases the budget and keeps priorities", () => {
    const budget = rupees(3_000_000)
    const r = estimate(input({ totalBudget: budget, priorityCategoryIds: ["catering"] }))
    expect(r.status).toBe("over_budget")
    expect(r.budget).toBe(budget)
    const allocated = sumPaisa(Object.values(r.suggestedAllocation))
    expect(allocated <= budget).toBe(true)
    expect(r.unallocated >= 0n).toBe(true)
    expect(r.suggestedAllocation["catering"]).toBe(line(r, "catering").amount.typical)
    expect(r.suggestedAllocation["venue"] < line(r, "venue").amount.typical).toBe(true)
  })

  it("over budget with priorities larger than the budget scales everything", () => {
    const budget = rupees(1_000_000)
    const r = estimate(input({ totalBudget: budget, priorityCategoryIds: ["catering"] }))
    expect(sumPaisa(Object.values(r.suggestedAllocation)) <= budget).toBe(true)
    expect(r.suggestedAllocation["catering"] < line(r, "catering").amount.typical).toBe(true)
  })

  it("over budget: suggests practical alternatives sorted by savings", () => {
    const r = estimate(input({ totalBudget: rupees(3_500_000) }))
    const kinds = r.alternatives.map((a) => a.kind)
    expect(kinds).toContain("reduce_guests")
    expect(kinds).toContain("lower_tier")
    expect(kinds).toContain("reduce_category_tier")
    expect(kinds).toContain("remove_category")
    for (let i = 1; i < r.alternatives.length; i++) {
      expect(r.alternatives[i - 1].savings >= r.alternatives[i].savings).toBe(true)
    }
    const guests = r.alternatives.find((a) => a.kind === "reduce_guests")!
    expect(guests.closesGap).toBe(guests.savings >= -r.difference)
  })

  it("does not suggest removing priority categories", () => {
    const r = estimate(input({ totalBudget: rupees(1_000_000), priorityCategoryIds: ["music"] }))
    expect(r.alternatives.some((a) => a.kind === "remove_category" && a.title.includes("Music"))).toBe(false)
  })

  it("treats a wedding with no events as a single event", () => {
    const r = estimate(input({ events: [] }))
    expect(line(r, "venue").amount.typical).toBe(rupees(300_000))
    expect(line(r, "catering").amount.typical).toBe(rupees(600_000))
  })

  it("flags unverified sample data", () => {
    const r = estimate(input())
    expect(r.warnings.join(" ")).toMatch(/sample data/)
  })

  it("is deterministic", () => {
    expect(estimate(input())).toEqual(estimate(input()))
  })
})
