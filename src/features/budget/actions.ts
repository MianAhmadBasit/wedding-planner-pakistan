"use server"

import { refresh } from "next/cache"
import { z } from "zod"

import { estimate } from "@/features/budget/engine"
import { loadWeddingEstimateInput, parseCalculatorOptions } from "@/features/budget/load"
import { dbFail, fail, ok, runAction, type ActionResult } from "@/lib/action-result"
import { assertWeddingEditor } from "@/lib/authz"
import { formObject, requiredText, uuid } from "@/lib/forms"
import { parsePkrToPaisa, toDbAmount } from "@/lib/money"
import { createClient } from "@/lib/supabase/server"

/** Save planned amounts and priority flags for every category on the Budget page. */
export async function saveAllocations(_prev: unknown, formData: FormData): Promise<ActionResult<null>> {
  return runAction(async () => {
    const weddingId = uuid.parse(formData.get("weddingId"))
    await assertWeddingEditor(weddingId)

    const updates = new Map<string, { planned: bigint; priority: boolean }>()
    const fieldErrors: Record<string, string> = {}
    for (const [key, value] of formData.entries()) {
      if (typeof value !== "string" || !key.startsWith("planned:")) continue
      const id = key.slice("planned:".length)
      if (!uuid.safeParse(id).success) continue
      const paisa = value.trim() === "" ? 0n : parsePkrToPaisa(value)
      if (paisa === null) {
        fieldErrors[key] = "Enter a valid amount, e.g. 250000 or 2.5 lakh."
        continue
      }
      updates.set(id, { planned: paisa, priority: formData.get(`priority:${id}`) === "on" })
    }
    if (Object.keys(fieldErrors).length) return fail("Please check the highlighted amounts.", fieldErrors)

    const supabase = await createClient()
    for (const [id, u] of updates) {
      const { error } = await supabase
        .from("budget_categories")
        .update({ planned_amount: toDbAmount(u.planned), is_priority: u.priority })
        .eq("id", id)
        .eq("wedding_id", weddingId)
      if (error) return dbFail(error)
    }
    refresh()
    return ok(null, "Budget allocation saved.")
  })
}

const addCategorySchema = z.object({ weddingId: uuid, name: requiredText(80, "Category name") })

export async function addCategory(_prev: unknown, formData: FormData): Promise<ActionResult<null>> {
  return runAction(async () => {
    const input = addCategorySchema.parse(formObject(formData))
    await assertWeddingEditor(input.weddingId)
    const supabase = await createClient()
    const { data: last } = await supabase
      .from("budget_categories")
      .select("sort_order")
      .eq("wedding_id", input.weddingId)
      .order("sort_order", { ascending: false })
      .limit(1)
      .maybeSingle()
    const { error } = await supabase.from("budget_categories").insert({
      wedding_id: input.weddingId,
      name: input.name,
      category_type: "custom",
      sort_order: (last?.sort_order ?? 0) + 1,
    })
    if (error) {
      if (error.code === "23505") return fail("You already have a category with this name.")
      return dbFail(error)
    }
    refresh()
    return ok(null, "Category added.")
  })
}

const deleteSchema = z.object({ weddingId: uuid, id: uuid })

export async function deleteCategory(_prev: unknown, formData: FormData): Promise<ActionResult<null>> {
  return runAction(async () => {
    const input = deleteSchema.parse(formObject(formData))
    await assertWeddingEditor(input.weddingId)
    const supabase = await createClient()
    const { error } = await supabase.from("budget_categories").delete().eq("id", input.id).eq("wedding_id", input.weddingId)
    if (error) return dbFail(error)
    refresh()
    return ok(null, "Category removed.")
  })
}

/**
 * Save an estimate snapshot. The estimate is recomputed here from database
 * price records; nothing calculated in the browser is trusted.
 */
export async function saveEstimate(_prev: unknown, formData: FormData): Promise<ActionResult<{ version: number }>> {
  return runAction(async () => {
    const weddingId = uuid.parse(formData.get("weddingId"))
    await assertWeddingEditor(weddingId)
    const apply = formData.get("apply") === "on"

    const sp: Record<string, string | string[]> = {
      tier: String(formData.get("tier") ?? ""),
      contingency: String(formData.get("contingency") ?? ""),
      priority: formData.getAll("priority").map(String),
      exclude: formData.getAll("exclude").map(String),
    }
    const loaded = await loadWeddingEstimateInput(weddingId)
    if (!loaded) return fail("Wedding not found.")
    const options = parseCalculatorOptions(sp, { tier: loaded.input.tier, contingencyPct: loaded.input.contingencyPct })
    const full = await loadWeddingEstimateInput(weddingId, options)
    if (!full) return fail("Wedding not found.")
    const result = estimate(full.input)

    const lines = result.lines
      .map((l) => {
        const bc = full.budgetCategoryByService.get(l.categoryId)
        return {
          budget_category_id: bc?.id ?? null,
          service_category_id: l.categoryId,
          key: l.key,
          name: l.name,
          status: l.status,
          price_estimate_id: l.priceId,
          unit: l.unit,
          quantity: l.quantity,
          quantity_label: l.quantityLabel,
          rate: l.rate ? { low: Number(l.rate.low), typical: Number(l.rate.typical), high: Number(l.rate.high) } : null,
          low: Number(l.amount.low),
          typical: Number(l.amount.typical),
          high: Number(l.amount.high),
          used_fallback_city: l.usedFallbackCity,
          is_verified: l.isVerified,
          estimated_amount: Number(l.amount.typical),
          planned_amount: result.suggestedAllocation[l.categoryId] !== undefined ? Number(result.suggestedAllocation[l.categoryId]) : null,
        }
      })
      .filter((l) => l.budget_category_id)

    const assumptions = {
      city_id: full.input.cityId,
      fallback_city_id: full.input.fallbackCityId,
      guest_count: full.input.guestCount,
      events: full.input.events.map((e) => ({ id: e.key, title: e.title, guests: e.guestCount })),
      tier: full.input.tier,
      contingency_pct: full.input.contingencyPct,
      rounding_paisa: Number(full.input.roundingPaisa),
      priorities: full.input.priorityCategoryIds,
      excluded: full.input.excludedCategoryIds,
      total_budget: Number(full.input.totalBudget),
      estimate_low: Number(result.total.low),
      estimate_high: Number(result.total.high),
    }

    const supabase = await createClient()
    const { data: version, error } = await supabase.rpc("save_budget_estimate", {
      p_wedding_id: weddingId,
      p_assumptions: assumptions,
      p_lines: lines,
      p_estimated_total: toDbAmount(result.total.typical),
      p_apply_to_plan: apply,
    })
    if (error) return dbFail(error)

    // Remember the chosen priorities on the wedding's categories.
    const prioritySet = new Set(options.priorityIds)
    for (const [serviceId, bc] of full.budgetCategoryByService) {
      const want = prioritySet.has(serviceId)
      if (want !== bc.is_priority) {
        await supabase.from("budget_categories").update({ is_priority: want }).eq("id", bc.id).eq("wedding_id", weddingId)
      }
    }
    refresh()
    return ok(
      { version: version ?? 0 },
      apply ? `Estimate v${version} saved and applied to your budget plan.` : `Estimate v${version} saved.`,
    )
  })
}
