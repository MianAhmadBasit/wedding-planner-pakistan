import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"

import { CheckboxField, MoneyInput, NativeSelect, TextInput } from "@/components/app/inputs"
import { EstimateDisclaimer, Notice, PageSkeleton } from "@/components/app/display"
import { PublicFooter, PublicHeader } from "@/components/app/public-header"
import { Button } from "@/components/ui/button"
import { EstimateView } from "@/features/budget/components/estimate-view"
import { estimate, TIERS, type Tier } from "@/features/budget/engine"
import { loadReferenceData } from "@/features/budget/load"
import { EVENT_TYPE_LABELS, EVENT_TYPES, TIER_LABELS } from "@/lib/labels"
import { paisaToInput, parsePkrToPaisa, rupees } from "@/lib/money"

export const metadata: Metadata = {
  title: "Wedding budget calculator for Pakistan",
  description:
    "Get an indicative wedding cost estimate for your city, guest count, events and style — venue, catering, decor, photography and more. Free, no sign-up needed.",
  alternates: { canonical: "/wedding-budget-calculator" },
}

function first(v: string | string[] | undefined) {
  return Array.isArray(v) ? v[0] : v
}

async function Calculator({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams
  const submitted = first(sp.city) !== undefined

  const budget = parsePkrToPaisa(first(sp.budget) ?? "") ?? rupees(2_500_000)
  const guestsRaw = Number(first(sp.guests))
  const guests = Number.isInteger(guestsRaw) && guestsRaw >= 0 && guestsRaw <= 100000 ? guestsRaw : 300
  const tierRaw = first(sp.tier)
  const tier: Tier = (TIERS as readonly string[]).includes(tierRaw ?? "") ? (tierRaw as Tier) : "standard"
  const eventsRaw = Array.isArray(sp.events) ? sp.events : sp.events ? [sp.events] : submitted ? [] : ["mehndi", "baraat", "walima"]
  const eventTypes = eventsRaw.filter((e): e is (typeof EVENT_TYPES)[number] => (EVENT_TYPES as string[]).includes(e) && e !== "custom")

  const initialRef = await loadReferenceData([])
  const cityParam = first(sp.city)
  const city = initialRef.cities.find((c) => c.id === cityParam) ?? initialRef.cities[0] ?? null
  const ref = city ? await loadReferenceData([city.id]) : initialRef

  const result = estimate({
    totalBudget: budget,
    guestCount: guests,
    events: eventTypes.map((t) => ({ key: t, title: EVENT_TYPE_LABELS[t], guestCount: guests })),
    tier,
    cityId: city?.id ?? null,
    fallbackCityId: ref.fallbackCityId,
    categories: ref.categories,
    prices: ref.prices,
    contingencyPct: ref.defaultContingencyPct,
    roundingPaisa: ref.roundingPaisa,
  })

  return (
    <div className="space-y-6">
      <form method="get" className="grid gap-4 rounded-2xl border bg-card p-5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="city" className="text-sm font-medium">City</label>
          <NativeSelect name="city" defaultValue={city?.id}>
            {ref.cities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </NativeSelect>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="budget" className="text-sm font-medium">Total budget</label>
          <MoneyInput name="budget" defaultValue={paisaToInput(budget)} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="guests" className="text-sm font-medium">Guests</label>
          <TextInput name="guests" type="number" min={0} max={100000} defaultValue={guests} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="tier" className="text-sm font-medium">Style</label>
          <NativeSelect name="tier" defaultValue={tier}>
            {Object.entries(TIER_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </NativeSelect>
        </div>
        <fieldset className="sm:col-span-2 lg:col-span-4">
          <legend className="mb-2 text-sm font-medium">Events</legend>
          <div className="flex flex-wrap gap-2">
            {EVENT_TYPES.filter((t) => t !== "custom").map((t) => (
              <CheckboxField key={t} name="events" value={t} label={EVENT_TYPE_LABELS[t]} defaultChecked={eventTypes.includes(t)} className="rounded-lg border bg-white px-3 py-1.5" />
            ))}
          </div>
        </fieldset>
        <div className="sm:col-span-2 lg:col-span-4">
          <Button type="submit" size="lg" className="h-10">Calculate</Button>
        </div>
      </form>

      {eventTypes.length === 0 && submitted ? <Notice tone="info">No events selected — costs are estimated as a single wedding day.</Notice> : null}

      <EstimateView result={result} tier={tier} cityName={city?.name ?? null} />

      <div className="rounded-2xl border bg-accent p-5">
        <h2 className="font-semibold">Save this plan and track every rupee</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Create a free account to edit each category, add your events, record bookings and payments, and share the plan with family.
        </p>
        <Button asChild className="mt-3">
          <Link href="/signup">Create my wedding plan</Link>
        </Button>
      </div>
    </div>
  )
}

export default function PublicCalculatorPage(props: PageProps<"/wedding-budget-calculator">) {
  return (
    <>
      <PublicHeader />
      <main className="mx-auto w-full max-w-6xl px-4 py-10">
        <h1 className="text-3xl font-semibold tracking-tight">Wedding budget calculator</h1>
        <p className="mt-2 max-w-2xl text-muted-foreground">
          See an indicative breakdown of wedding costs for your city. Nothing is saved — this is a preview.
        </p>
        <div className="mt-4">
          <EstimateDisclaimer />
        </div>
        <div className="mt-6">
          <Suspense fallback={<PageSkeleton />}>
            <Calculator searchParams={props.searchParams} />
          </Suspense>
        </div>
      </main>
      <PublicFooter />
    </>
  )
}
