import Link from "next/link"
import { Suspense } from "react"
import { Calculator, Trash2 } from "lucide-react"

import { ActionForm, Field, SubmitButton } from "@/components/app/action-form"
import { HealthBadge, MoneyText, PageHeader, PageSkeleton, Section, StatCard } from "@/components/app/display"
import { TextInput } from "@/components/app/inputs"
import { Button } from "@/components/ui/button"
import { addCategory, deleteCategory, saveAllocations } from "@/features/budget/actions"
import { PlannedInput } from "@/features/budget/components/planned-input"
import { getCategorySummary, getFinancialSummary } from "@/features/weddings/queries"
import { messages } from "@/i18n/messages"
import { requireWeddingPage } from "@/lib/authz"
import { paisaToInput, toPaisa } from "@/lib/money"


async function Budget({ params }: { params: Promise<{ weddingId: string }> }) {
  const { weddingId } = await params
  const access = await requireWeddingPage(weddingId)
  const [summary, categories] = await Promise.all([getFinancialSummary(weddingId), getCategorySummary(weddingId)])
  if (!summary) return null
  const unallocated = toPaisa(summary.unallocated)

  return (
    <>
      <PageHeader
        title="Budget"
        description="Allocate your total budget across categories. Every amount is yours to change."
        actions={
          <Button asChild variant="outline">
            <Link href={`/w/${weddingId}/budget/calculator`}>
              <Calculator /> Open calculator
            </Link>
          </Button>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label={messages.metrics.budget.label} value={<MoneyText value={summary.total_budget} />} emphasis />
        <StatCard label={messages.metrics.planned.label} value={<MoneyText value={summary.planned_total} />} help={messages.metrics.planned.help} />
        <StatCard
          label={unallocated >= 0n ? "Not yet allocated" : "Allocated beyond budget"}
          value={<MoneyText value={unallocated >= 0n ? unallocated : -unallocated} className={unallocated < 0n ? "text-destructive" : undefined} />}
        />
        <StatCard label="Health" value={<HealthBadge health={summary.health} />} help={messages.metrics.projected.help} />
      </div>

      <Section title="Category allocation" description="Estimated comes from your latest saved estimate. Projected is the larger of planned and booked + spent.">
        <ActionForm action={saveAllocations} resetOnSuccess={false}>
          <input type="hidden" name="weddingId" value={weddingId} />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-sm">
              <caption className="sr-only">Budget categories</caption>
              <thead className="text-left text-xs text-muted-foreground">
                <tr className="border-b">
                  <th scope="col" className="py-2 pr-3 font-medium">Category</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">Estimated</th>
                  <th scope="col" className="px-3 py-2 font-medium">Planned</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">Booked</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">Spent</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">Paid</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">Projected</th>
                  <th scope="col" className="px-3 py-2 font-medium">Priority</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {categories.map((c) => {
                  const over = toPaisa(c.committed) + toPaisa(c.actual) > toPaisa(c.planned) && toPaisa(c.planned) > 0n
                  return (
                    <tr key={c.category_id}>
                      <th scope="row" className="py-2 pr-3 text-left font-medium">
                        {c.name}
                        {c.category_type === "custom" ? <span className="ml-1 text-xs font-normal text-muted-foreground">(custom)</span> : null}
                      </th>
                      <td className="px-3 py-2 text-right text-muted-foreground"><MoneyText value={c.estimated} /></td>
                      <td className="px-3 py-2">
                        <PlannedInput
                          name={`planned:${c.category_id}`}
                          defaultValue={paisaToInput(toPaisa(c.planned))}
                          label={`Planned amount for ${c.name}`}
                          disabled={!access.canEdit}
                        />
                      </td>
                      <td className="px-3 py-2 text-right"><MoneyText value={c.committed} /></td>
                      <td className="px-3 py-2 text-right"><MoneyText value={c.actual} /></td>
                      <td className="px-3 py-2 text-right"><MoneyText value={c.paid} /></td>
                      <td className={`px-3 py-2 text-right font-medium ${over ? "text-destructive" : ""}`}>
                        <MoneyText value={c.projected} />
                        {over ? <span className="block text-xs font-normal">over plan</span> : null}
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="checkbox"
                          name={`priority:${c.category_id}`}
                          defaultChecked={c.is_priority}
                          disabled={!access.canEdit}
                          aria-label={`Priority: ${c.name}`}
                          className="size-4 accent-primary"
                        />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          {access.canEdit ? (
            <div className="mt-4 flex justify-end">
              <SubmitButton>Save allocation</SubmitButton>
            </div>
          ) : null}
        </ActionForm>
      </Section>

      {access.canEdit ? (
        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <Section title="Add a custom category">
            <ActionForm action={addCategory} className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <input type="hidden" name="weddingId" value={weddingId} />
              <Field label="Category name" name="name" className="flex-1">
                <TextInput name="name" maxLength={80} placeholder="e.g. Bridal shower" />
              </Field>
              <SubmitButton>Add</SubmitButton>
            </ActionForm>
          </Section>
          <Section title="Remove a category" description="Only categories without bookings or expenses can be removed.">
            <ul className="divide-y text-sm">
              {categories.filter((c) => !c.has_dependants).map((c) => (
                <li key={c.category_id} className="flex items-center justify-between gap-2 py-1.5">
                  <span>{c.name}</span>
                  <ActionForm action={deleteCategory} confirmMessage={`Remove “${c.name}” from your budget?`}>
                    <input type="hidden" name="weddingId" value={weddingId} />
                    <input type="hidden" name="id" value={c.category_id} />
                    <SubmitButton variant="ghost" size="sm">
                      <Trash2 /> <span className="sr-only">Remove {c.name}</span>
                    </SubmitButton>
                  </ActionForm>
                </li>
              ))}
            </ul>
          </Section>
        </div>
      ) : null}
    </>
  )
}

export default function BudgetPage(props: PageProps<"/w/[weddingId]/budget">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Budget params={props.params} />
    </Suspense>
  )
}
