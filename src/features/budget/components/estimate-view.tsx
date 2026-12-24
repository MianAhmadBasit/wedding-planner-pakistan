import { EstimateDisclaimer, MoneyText, Notice, StatusPill } from "@/components/app/display"
import type { EstimateResult } from "@/features/budget/engine"
import { TIER_LABELS, UNIT_LABELS } from "@/lib/labels"
import { formatPKR } from "@/lib/money"

/** Transparent breakdown of an estimate. Server component; pure display of engine output. */
export function EstimateView({ result, tier, cityName }: { result: EstimateResult; tier: string; cityName: string | null }) {
  const over = result.status === "over_budget"
  return (
    <div className="space-y-5">
      <EstimateDisclaimer />

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border bg-accent p-4">
          <p className="text-xs font-medium text-muted-foreground">Indicative total (typical)</p>
          <p className="mt-1 text-2xl font-semibold tracking-tight">
            <MoneyText value={result.total.typical} />
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Range <MoneyText value={result.total.low} /> – <MoneyText value={result.total.high} />
          </p>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <p className="text-xs font-medium text-muted-foreground">Your budget</p>
          <p className="mt-1 text-2xl font-semibold tracking-tight">
            <MoneyText value={result.budget} />
          </p>
          <p className={`mt-1 text-xs font-medium ${over ? "text-destructive" : "text-success"}`}>
            {over ? `Over budget by ${formatPKR(-result.difference)}` : `Within budget — ${formatPKR(result.difference)} to spare`}
          </p>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <p className="text-xs font-medium text-muted-foreground">Cost per guest</p>
          <p className="mt-1 text-2xl font-semibold tracking-tight">
            <MoneyText value={result.costPerGuest} />
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {TIER_LABELS[tier as keyof typeof TIER_LABELS] ?? tier} style{cityName ? ` · ${cityName}` : ""} · contingency{" "}
            {(result.contingencyBasisPoints / 100).toString()}%
          </p>
        </div>
      </div>

      {result.warnings.map((w) => (
        <Notice key={w} tone="warning">
          {w}
        </Notice>
      ))}

      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full min-w-[720px] text-sm">
          <caption className="sr-only">Estimate breakdown by category</caption>
          <thead className="bg-muted/60 text-left text-xs text-muted-foreground">
            <tr>
              <th scope="col" className="px-3 py-2 font-medium">Category</th>
              <th scope="col" className="px-3 py-2 font-medium">How it&apos;s calculated</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Low</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Typical</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">High</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Suggested allocation</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {result.lines.map((l) => (
              <tr key={l.categoryId} className={l.status === "excluded" ? "text-muted-foreground" : undefined}>
                <th scope="row" className="px-3 py-2 text-left font-medium">
                  {l.name}
                  <span className="ml-2 inline-flex gap-1 align-middle">
                    {l.isPriority ? <StatusPill tone="primary">Priority</StatusPill> : null}
                    {l.usedFallbackCity ? <StatusPill tone="warning">General estimate</StatusPill> : null}
                  </span>
                </th>
                <td className="px-3 py-2 text-xs text-muted-foreground">
                  {l.status === "priced" && l.rate && l.unit
                    ? `${formatPKR(l.rate.typical)} ${UNIT_LABELS[l.unit]} × ${l.quantityLabel}`
                    : l.status === "contingency"
                      ? l.quantityLabel
                      : l.status === "excluded"
                        ? "Excluded by you"
                        : "No indicative price — enter your own amount"}
                </td>
                <td className="px-3 py-2 text-right"><MoneyText value={l.amount.low} /></td>
                <td className="px-3 py-2 text-right font-medium"><MoneyText value={l.amount.typical} /></td>
                <td className="px-3 py-2 text-right"><MoneyText value={l.amount.high} /></td>
                <td className="px-3 py-2 text-right">
                  {result.suggestedAllocation[l.categoryId] !== undefined ? <MoneyText value={result.suggestedAllocation[l.categoryId]} /> : "—"}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot className="border-t bg-muted/40 font-semibold">
            <tr>
              <th scope="row" colSpan={2} className="px-3 py-2 text-left">Total</th>
              <td className="px-3 py-2 text-right"><MoneyText value={result.total.low} /></td>
              <td className="px-3 py-2 text-right"><MoneyText value={result.total.typical} /></td>
              <td className="px-3 py-2 text-right"><MoneyText value={result.total.high} /></td>
              <td className="px-3 py-2 text-right">
                <MoneyText value={result.budget - result.unallocated} />
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
      {result.unallocated > 0n ? (
        <p className="text-xs text-muted-foreground">
          The suggested allocation leaves <MoneyText value={result.unallocated} /> of your budget unallocated.
        </p>
      ) : null}

      {result.byEvent.length > 0 ? (
        <div>
          <h3 className="mb-2 font-semibold">By event (typical)</h3>
          <ul className="grid gap-2 sm:grid-cols-3">
            {result.byEvent.map((e) => (
              <li key={e.key} className="rounded-lg border bg-card px-3 py-2 text-sm">
                <p className="text-muted-foreground">{e.title}</p>
                <p className="font-semibold"><MoneyText value={e.typical} /></p>
              </li>
            ))}
            <li className="rounded-lg border bg-card px-3 py-2 text-sm">
              <p className="text-muted-foreground">Wedding-wide (clothing, jewellery, contingency…)</p>
              <p className="font-semibold"><MoneyText value={result.weddingWideTypical} /></p>
            </li>
          </ul>
        </div>
      ) : null}

      {result.alternatives.length > 0 ? (
        <div>
          <h3 className="mb-2 font-semibold">Ways to fit your budget</h3>
          <ul className="grid gap-2 sm:grid-cols-2">
            {result.alternatives.map((a) => (
              <li key={a.title} className="rounded-lg border bg-card p-3 text-sm">
                <p className="font-medium">{a.title}</p>
                <p className="mt-0.5 text-muted-foreground">{a.detail}</p>
                <p className="mt-1 text-xs">
                  Saves about <MoneyText value={a.savings} className="font-semibold" />
                  {a.closesGap ? " — enough to close the gap" : ""}
                </p>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  )
}
