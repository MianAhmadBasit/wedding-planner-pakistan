/**
 * UI text dictionary. English is the default. The structure is ready for
 * Urdu (Phase 4): add `ur` with the same keys and pick by the user's
 * preferred_language; set <html dir="rtl"> for Urdu (see src/i18n/locale.ts).
 * Shared labels (navigation, statuses, disclaimers) live here so they stay
 * consistent across the app.
 */
export const en = {
  app: {
    name: "Wedding Planner Pakistan",
    tagline: "Plan the wedding you can afford, understand every cost, and keep everything organised.",
  },
  disclaimer: {
    estimate:
      "Indicative estimate only. Actual prices depend on date, location, guest count, vendor, package, and availability.",
    sample: "Prices are sample data that has not yet been verified by our team.",
  },
  nav: {
    overview: "Overview",
    budget: "Budget",
    calculator: "Calculator",
    events: "Events",
    bookings: "Bookings",
    expenses: "Expenses",
    payments: "Payments",
    checklist: "Checklist",
    reports: "Reports",
    settings: "Settings",
    myWeddings: "My weddings",
    account: "Account",
    notifications: "Notifications",
    admin: "Admin",
    signOut: "Sign out",
  },
  health: {
    on_track: "On track",
    near_limit: "Near limit",
    over_budget: "Over budget",
  },
  metrics: {
    budget: { label: "Total budget", help: "The amount your family has decided it can spend." },
    estimate: { label: "Estimated total", help: "Indicative expected cost from your latest saved estimate." },
    planned: { label: "Planned", help: "The amounts you have allocated to each category." },
    committed: { label: "Confirmed bookings", help: "Agreed value of bookings marked confirmed or completed." },
    actual: { label: "Actual expenses", help: "Costs you have recorded as expenses (excluding cancelled)." },
    paid: { label: "Paid", help: "Money already paid, minus refunds." },
    outstanding: { label: "Outstanding", help: "Still owed on confirmed bookings and recorded expenses." },
    projected: { label: "Projected spend", help: "For each category, the larger of what you planned and what is booked or spent." },
    remaining: { label: "Remaining budget", help: "Total budget minus projected spend." },
  },
} as const

export type Messages = typeof en
export const messages = en
