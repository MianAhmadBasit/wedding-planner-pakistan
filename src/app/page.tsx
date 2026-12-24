import Link from "next/link"
import { CalendarHeart, Calculator, ListChecks, ShieldCheck, Users, Wallet } from "lucide-react"

import { PublicFooter, PublicHeader } from "@/components/app/public-header"
import { Button } from "@/components/ui/button"
import { messages } from "@/i18n/messages"

const features = [
  {
    icon: Calculator,
    title: "Budget calculator",
    body: "Indicative costs for your city, guest count, events and style — every line editable.",
  },
  {
    icon: CalendarHeart,
    title: "Every event in one plan",
    body: "Mehndi, Baraat, Walima or your own events, each with its own guests and budget.",
  },
  {
    icon: Wallet,
    title: "Bookings, expenses & payments",
    body: "Track deposits, instalments and balances. Budget, committed, spent and paid are never mixed up.",
  },
  {
    icon: ListChecks,
    title: "Ready-made checklist",
    body: "A practical checklist dated from your wedding day, fully editable.",
  },
  {
    icon: Users,
    title: "Plan together",
    body: "Invite family members to edit or simply view the plan.",
  },
  {
    icon: ShieldCheck,
    title: "Private by default",
    body: "Your wedding data is visible only to the people you invite.",
  },
]

export default function HomePage() {
  return (
    <>
      <PublicHeader />
      <main>
        <section className="bg-gradient-to-b from-accent to-background">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:py-24">
            <p className="text-sm font-semibold tracking-wide text-primary uppercase">For Pakistani families</p>
            <h1 className="mt-3 max-w-3xl text-4xl font-semibold tracking-tight sm:text-5xl">
              Plan the wedding you can afford.
            </h1>
            <p className="mt-4 max-w-2xl text-lg text-muted-foreground">{messages.app.tagline}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg" className="h-11 px-5">
                <Link href="/signup">Start planning — it&apos;s free</Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="h-11 px-5">
                <Link href="/wedding-budget-calculator">Try the budget calculator</Link>
              </Button>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-14">
          <h2 className="text-2xl font-semibold tracking-tight">How it works</h2>
          <ol className="mt-6 grid gap-4 sm:grid-cols-3">
            {[
              ["Set your budget", "Tell us your city, guest count, events and the total you can spend."],
              ["See an honest estimate", "Get an indicative breakdown by category and event, then adjust it."],
              ["Track every rupee", "Record bookings, expenses and payments, and watch your budget health."],
            ].map(([title, body], i) => (
              <li key={title} className="rounded-xl border bg-card p-5">
                <span className="flex size-8 items-center justify-center rounded-full bg-secondary text-sm font-semibold">
                  {i + 1}
                </span>
                <h3 className="mt-3 font-semibold">{title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="mx-auto max-w-6xl px-4 pb-16">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {features.map(({ icon: Icon, title, body }) => (
              <div key={title} className="rounded-xl border bg-card p-5">
                <Icon className="size-5 text-primary" aria-hidden />
                <h3 className="mt-3 font-semibold">{title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{body}</p>
              </div>
            ))}
          </div>
          <p className="mt-8 rounded-lg bg-muted px-4 py-3 text-sm text-muted-foreground">
            {messages.disclaimer.estimate} {messages.disclaimer.sample}
          </p>
        </section>
      </main>
      <PublicFooter />
    </>
  )
}
