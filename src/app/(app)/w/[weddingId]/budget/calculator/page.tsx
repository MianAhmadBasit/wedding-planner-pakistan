import { Suspense } from "react"

import { ActionForm, SubmitButton } from "@/components/app/action-form"
import { CheckboxField, NativeSelect, TextInput } from "@/components/app/inputs"
import { EmptyState, PageHeader, PageSkeleton, Section } from "@/components/app/display"
import { Button } from "@/components/ui/button"
import { saveEstimate } from "@/features/budget/actions"
import { EstimateView } from "@/features/budget/components/estimate-view"
import { estimate } from "@/features/budget/engine"
import { loadWeddingEstimateInput, parseCalculatorOptions } from "@/features/budget/load"
import { requireWeddingPage } from "@/lib/authz"
import { formatDateTime } from "@/lib/dates"
import { TIER_LABELS } from "@/lib/labels"
import { formatPKR, toPaisa } from "@/lib/money"
import { createClient } from "@/lib/supabase/server"

async function Calculator({
  params,
  searchParams,
}: {
  params: Promise<{ weddingId: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const { weddingId } = await params
  const sp = await searchParams
  const access = await requireWeddingPage(weddingId)

  const base = await loadWeddingEstimateInput(weddingId)
  if (!base) return <EmptyState title="Wedding not found" />
  const options = parseCalculatorOptions(sp, {
    tier: base.input.tier,
    contingencyPct: base.input.contingencyPct,
  })
  const hasQuery = Object.keys(sp).length > 0
  const loaded = await loadWeddingEstimateInput(weddingId, hasQuery ? options : {})
  if (!loaded) return <EmptyState title="Wedding not found" />
  const result = estimate(loaded.input)
  const chosen = {
    tier: loaded.input.tier,
    contingency: loaded.input.contingencyPct,
    priorities: new Set(loaded.input.priorityCategoryIds),
    excluded: new Set(loaded.input.excludedCategoryIds),
  }

  const supabase = await createClient()
  const { data: snapshots } = await supabase
    .from("budget_estimate_snapshots")
    .select("version, estimated_total, created_at")
    .eq("wedding_id", weddingId)
    .order("version", { ascending: false })
    .limit(5)

  const selectable = loaded.input.categories.filter((c) => !c.isContingency)

  return (
    <>
      <PageHeader
        title="Budget calculator"
        description={`Indicative estimate for ${loaded.wedding.guest_count.toLocaleString("en-US")} guests across ${Math.max(1, loaded.input.events.length)} event(s)${loaded.cityName ? ` in ${loaded.cityName}` : ""}. Change guests, budget or city in Settings; events on the Events page.`}
      />

      <Section title="Assumptions" description="Adjust and press “Update estimate”. Nothing is saved until you choose to.">
        <form method="get" className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="tier" className="text-sm font-medium">Package style</label>
              <NativeSelect name="tier" defaultValue={chosen.tier}>
                {Object.entries(TIER_LABELS).map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </NativeSelect>
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="contingency" className="text-sm font-medium">Contingency reserve (%)</label>
              <TextInput name="contingency" type="number" min={0} max={25} step={0.5} defaultValue={chosen.contingency} />
              <p className="text-xs text-muted-foreground">5–10% is a sensible cushion for surprises.</p>
            </div>
          </div>
          <fieldset className="min-w-0">
            <legend className="mb-2 text-sm font-medium">Categories</legend>
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full min-w-[480px] text-sm">
                <thead className="bg-muted/60 text-left text-xs text-muted-foreground">
                  <tr>
                    <th scope="col" className="px-3 py-2 font-medium">Category</th>
                    <th scope="col" className="px-3 py-2 font-medium">Priority</th>
                    <th scope="col" className="px-3 py-2 font-medium">Exclude</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {selectable.map((c) => (
                    <tr key={c.id}>
                      <td className="px-3 py-1.5">{c.name}{c.isOptional ? <span className="ml-1 text-xs text-muted-foreground">(optional)</span> : null}</td>
                      <td className="px-3 py-1.5">
                        <CheckboxField name="priority" value={c.id} id={`p-${c.id}`} label="" aria-label={`Priority: ${c.name}`} defaultChecked={chosen.priorities.has(c.id)} />
                      </td>
                      <td className="px-3 py-1.5">
                        <CheckboxField name="exclude" value={c.id} id={`x-${c.id}`} label="" aria-label={`Exclude: ${c.name}`} defaultChecked={chosen.excluded.has(c.id)} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">Priorities are protected when the plan must be scaled down. They never increase your budget.</p>
          </fieldset>
          <Button type="submit" variant="outline">Update estimate</Button>
        </form>
      </Section>

      <div className="mt-6">
        <EstimateView result={result} tier={chosen.tier} cityName={loaded.cityName} />
      </div>

      {access.canEdit ? (
        <Section title="Save this estimate" className="mt-6" description="Saving keeps a permanent copy of the prices used, so later price updates never change this plan.">
          <ActionForm action={saveEstimate} resetOnSuccess={false} className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <input type="hidden" name="weddingId" value={weddingId} />
            <input type="hidden" name="tier" value={chosen.tier} />
            <input type="hidden" name="contingency" value={chosen.contingency} />
            {[...chosen.priorities].map((id) => <input key={`p${id}`} type="hidden" name="priority" value={id} />)}
            {[...chosen.excluded].map((id) => <input key={`x${id}`} type="hidden" name="exclude" value={id} />)}
            <CheckboxField name="apply" label="Also use the suggested amounts as my budget allocation" defaultChecked />
            <SubmitButton>Save estimate ({formatPKR(result.total.typical)})</SubmitButton>
          </ActionForm>
        </Section>
      ) : null}

      {snapshots && snapshots.length > 0 ? (
        <Section title="Saved estimates" className="mt-6">
          <ul className="divide-y text-sm">
            {snapshots.map((s) => (
              <li key={s.version} className="flex justify-between py-2">
                <span>Version {s.version} · {formatDateTime(s.created_at, access.user.timezone)}</span>
                <span className="font-medium">{formatPKR(toPaisa(s.estimated_total))}</span>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
    </>
  )
}

export default function CalculatorPage(props: PageProps<"/w/[weddingId]/budget/calculator">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Calculator params={props.params} searchParams={props.searchParams} />
    </Suspense>
  )
}
