# Wedding Planner Pakistan — Implementation Plan

> Source spec: `WEDDING_PLANNER_PAKISTAN_CURSOR.md`
> Status: **Proposed — awaiting confirmation before coding**
> Date: 2026-12-23

---

## 1. Repository Assessment

| Item | Finding |
|---|---|
| Existing code | None. Folder holds only the spec and an empty `Agents.md`. |
| Git | Not a git repository yet. |
| Tooling available | Node 24.21, npm 12.0, pnpm 12.16, Git 2.55, Docker 29.7, Supabase CLI 3.8 (via `npx`). |
| Implication | Greenfield build. Nothing to preserve. Local Supabase (Docker) can be used for development and RLS tests without a cloud project. |

**Credentials needed (none exist yet):**

| Variable | Where used | Needed when |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | browser + server | M1 (local values come from `supabase start`) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | browser + server | M1 |
| `SUPABASE_SERVICE_ROLE_KEY` | server-only: seed scripts, test setup, admin jobs. Never imported in client code. | M1 |
| `NEXT_PUBLIC_SITE_URL` | auth redirects, canonical URLs, sitemap | M1 |
| Hosted Supabase project + Vercel project | deployment | M10 (end of Phase 1) |
| SMTP provider (optional) | production auth emails | before launch; local dev uses Supabase Inbucket |

---

## 2. Architecture

### 2.1 Stack (as specified)

Next.js (latest stable, App Router) · TypeScript strict · Tailwind CSS · shadcn/ui · Lucide · Supabase (Postgres, Auth, Storage) · Zod · React Hook Form · Recharts · date-fns · Vitest · Playwright · pgTAP (`supabase test db`) for RLS tests · pnpm · Vercel.

Additions (justified):
- **next-intl** — English only in Phase 1, but every label goes through message files so Urdu/RTL in Phase 4 is a translation task, not a rewrite.
- **@supabase/ssr** — cookie-based auth for server components and server actions.

### 2.2 Folder layout

```
src/
  app/
    (public)/            landing, calculator preview, FAQ/disclaimer, legal
    (auth)/              login, signup, forgot/reset password
    (app)/
      onboarding/
      w/[weddingId]/     customer workspace: overview, budget, events,
                         bookings, expenses, payments, checklist, reports, settings
      admin/             pricing DB, cities, categories, users (Phase 1 subset)
  features/
    budget/      engine/ (pure TS), schemas.ts, actions.ts, queries.ts, components/
    events/  expenses/  payments/  bookings/  tasks/  weddings/  pricing/  auth/
  lib/
    money/       paisa <-> PKR parsing/formatting, safe integer arithmetic
    supabase/    server.ts, browser.ts, admin.ts (server-only guard)
    authz/       requireUser(), requireWeddingRole(), requireAdmin()
  components/ui/ shadcn primitives
  messages/en.json
supabase/
  migrations/    one migration per milestone area
  seed.sql       cities, categories, SAMPLE price ranges (labelled unverified)
  tests/         pgTAP RLS tests
tests/
  unit/  e2e/
docs/
```

Rule: UI → server action → Zod validation → authz check → DB (RLS still applies). Business calculations live in pure functions under `features/*/engine` so they are unit-testable and reused by both dashboard and reports.

### 2.3 Money

- All amounts stored as **`bigint` paisa** with `CHECK (amount >= 0)`; every financial table carries `currency char(3) NOT NULL DEFAULT 'PKR'`.
- TypeScript side uses `bigint`-safe helpers in `lib/money` (no `number` arithmetic on money). Display: `PKR 250,000` (paisa hidden unless non-zero).
- Refunds and corrections are separate rows (`payments` with `direction = 'refund'`, `financial_adjustments`), never negative amounts.
- Aggregations for dashboards/reports are done **in SQL** (views / RPC functions), not by summing values in the UI.

### 2.4 Financial definitions (single source of truth, documented in `docs/DATABASE.md`)

| Metric | Definition |
|---|---|
| Budget | `weddings.total_budget` |
| Estimate | `estimated_total` of the latest `budget_estimate_snapshots` row |
| Planned | Σ `budget_categories.planned_amount` (user allocations) |
| Committed | Σ `bookings.agreed_amount` where status = Confirmed/Completed |
| Actual expense | Σ `expenses.amount` where status ≠ Cancelled |
| Paid | Σ completed payments − Σ completed refunds |
| Outstanding | (Committed + expenses not linked to a booking) − Paid, floor 0 |
| Projected total | Σ per category of max(planned, committed + unlinked expenses) |
| Remaining budget | Budget − Projected total (may be negative → shown as “Over by …”) |
| Health | On track < threshold ≤ Near limit ≤ 100% < Over budget (threshold default 90%, per-wedding override) |

> These definitions are a proposal (see Open Decisions).

### 2.5 Estimate engine (Module 2 + 3)

Inputs: city, guest count, events[], style → package tier, priorities, contingency %.

Per category, pick the active `price_estimates` row for (category, city, tier); if the city has no row, fall back to the **“Other / custom city”** row and flag it visibly (“No data for Sialkot — using general estimate”). Then:

- `per_guest` → typical × event guest count, per event that uses the category
- `per_event` → typical × number of applicable events
- `per_day` / `per_hour` / `per_item` → typical × user-editable quantity
- `package` → typical once per wedding

Output: low / typical / high per category, event-wise split, cost per guest, contingency reserve, total, and a list of over-budget alternatives (reduce guests by N → saves X; drop to lower tier → saves Y; remove optional categories). Priorities shift allocation weight but **never increase the budget**.

Each saved estimate writes a `budget_estimate_snapshots` row containing the exact price-record ids and amounts used, so later admin price edits never change old plans. Admin edits to prices create a new row (`effective_from`) and deactivate the old one — history is append-only.

### 2.6 Security model

- `user_roles` rows: `customer` is created by a signup trigger. `planner`/`vendor` can be self-selected in onboarding through a `SECURITY DEFINER` function that refuses `admin`; their business records start as `pending`. `admin` is granted only via SQL/seed or by another admin.
- RLS on every table. Helper functions (`SECURITY DEFINER`, `STABLE`, fixed `search_path`): `is_admin()`, `wedding_role(wedding_id)` → owner/editor/viewer/null, `is_planner_for(wedding_id)` (Phase 2), `vendor_owns(business_id)` (Phase 3).
- Server actions re-check authorisation and never accept `owner_id`, `role`, `created_by` or computed totals from the client (mass-assignment guard via explicit Zod schemas that whitelist fields).
- Private Storage bucket for receipts/attachments, path `wedding/{id}/...`, storage RLS mirroring wedding membership, signed URLs for download.
- `activity_logs` written by DB triggers on expenses, payments, bookings, budget categories, role changes.
- Auth rate limits via Supabase Auth settings; public endpoints get a small DB-backed limiter (Phase 1) with a boundary for Upstash later.
- Private routes send `noindex` and are excluded from the sitemap.

---

## 3. Phase 1 Milestones (Core Wedding Financial Planner)

Each milestone ends with: files changed, migrations added, tests run + results, known issues, next step — and is appended to `CHANGELOG.md`.

### M0 — Project scaffold
- `git init`, Next.js + TS strict, Tailwind, shadcn/ui, ESLint/Prettier, Vitest, Playwright, next-intl.
- `supabase init`, local stack running, `.env.example`, README skeleton, `docs/` stubs, fill `Agents.md` with working rules.
- **Done when:** `pnpm dev`, `pnpm test`, `pnpm lint`, `pnpm typecheck` all pass; `supabase start` works.

### M1 — Design system and app shell
- Theme tokens (plum `#54243D`, champagne `#D6B77A`, ivory, charcoal, muted; accessible success/warning/danger), contrast-checked — champagne used for fills/accents only, never small text on white.
- Inter + Urdu-capable font (Noto Nastaliq Urdu) loaded; `dir` attribute plumbing for RTL.
- Responsive shell: sidebar on desktop, bottom/drawer nav on mobile; customer + admin nav.
- Shared components: `MoneyInput`, `MoneyText`, `StatCard`, `HealthBadge` (icon + text, not colour alone), `EmptyState`, `ConfirmDialog`, skeletons, toast.

### M2 — Database schema, seed, RLS (Phase 1 tables)
Tables: `profiles`, `user_roles`, `cities`, `service_categories`, `price_estimates`, `platform_settings`, `weddings`, `wedding_members`, `events`, `budget_categories`, `budget_estimate_snapshots`, `bookings` (manual entry in Phase 1: vendor name free text, agreed amount, deposit, status), `expenses`, `payments`, `financial_adjustments`, `wedding_tasks`, `task_templates`, `file_attachments`, `activity_logs`, `notifications`.
- Marketplace tables (`vendor_*`, `quotations`, `reviews`, planner tables) are **designed now** and added in their phase, with FK slots (e.g. `bookings.vendor_business_id` nullable) reserved.
- Constraints: amounts ≥ 0, status enums, `ends_at > starts_at`, category deletion blocked if expenses/bookings reference it.
- Indexes on all FKs, status columns, (city, category, tier, is_active), dates.
- Seed: 11 cities, 14 categories, **sample** price ranges per city × tier, each with `source_note = 'SAMPLE — unverified seed data'`.
- pgTAP tests: customer A cannot read/write customer B's wedding, events, expenses, payments, files; non-admin cannot write prices or grant roles.

### M3 — Authentication and onboarding
- Sign up / login / logout / forgot + reset password (Supabase Auth, email+password); phone stored in E.164 with `+92` validation.
- Onboarding wizard (customer): name, city, date/approx month, budget, guests, events, language → creates the wedding in one transactional RPC.
- Role choice (customer / planner / vendor) — planner/vendor forms capture basic business info and land on a "pending — coming soon" screen until Phases 2–3.
- Route protection in middleware + per-page `requireUser()`.

### M4 — Wedding and event CRUD
- Wedding overview page; edit wedding details.
- Events: add / edit / reorder (sort_order) / remove; types Engagement … Custom; date/time stored UTC, shown in Asia/Karachi (user tz); status Draft → Cancelled; per-event guests and budget.

### M5 — Budget calculator and price-estimate engine
- Pure engine in `features/budget/engine` with thorough unit tests (per-guest maths, fallbacks, contingency, rounding, over-budget alternatives, no float drift).
- Calculator UI: inputs → transparent breakdown (each line shows unit, rate, quantity, source city/tier, low–typical–high) → "Apply as my allocation" → user edits any category → save.
- Custom categories; delete when no dependants.
- Disclaimer component on every estimate view: *"Indicative estimate only. Actual prices depend on date, location, guest count, vendor, package, and availability."*
- Public `/wedding-budget-calculator` preview (no login, nothing saved, same engine, uses public read-only price view).
- Admin: pricing database editor (create new version, deactivate, mark reviewed), city and category managers. All admin actions checked server-side + RLS.

### M6 — Bookings, expenses and payments
- Manual bookings (vendor name, category, event, agreed amount, deposit, instalment schedule, status).
- Expenses: add / edit / delete with category, event, optional booking, due date, status, method, notes, receipt upload (private bucket).
- Payments: full and partial against an expense or booking; payee type (vendor / planner / other); refunds as separate rows; status recalculated by DB function (Unpaid / Partially paid / Paid / Overdue via due date).
- Multi-row financial writes go through Postgres functions (single transaction).
- Unit tests for balance/status logic; pgTAP for write permissions.

### M7 — Customer dashboard and reports
- Summary cards: Budget, Estimate, Committed, Actual, Paid, Outstanding, Remaining — each with a one-line definition tooltip.
- Health badge with configurable threshold; allocation chart, category spend (planned vs actual), event timeline, upcoming tasks, pending payments, recent activity, suggested next steps, helpful empty states.
- Reports: budget summary, category-wise, event-wise, paid vs outstanding, planned vs actual — computed by SQL functions; CSV export (PDF is Phase 4). Charts paired with accessible tables.

### M8 — Checklist and tasks
- Seeded editable templates applied on wedding creation; task CRUD (title, description, due, assignee among wedding members, event, priority, status).
- In-app notifications for tasks and payments due within N days (daily job via Supabase `pg_cron`, or on-login check if cron unavailable).

### M9 — Family sharing and settings
- Invite family members by email as editor/viewer (`wedding_members`); viewer is read-only in RLS.
- Settings: profile, language preference, notification preferences, health threshold, contingency %.

### M10 — Hardening and Phase 1 sign-off
- Playwright journeys: sign-up → onboarding → budget → edit allocation → add event → add expense → partial + full payment → dashboard figures correct; mobile viewport run.
- Security pass: RLS test matrix, server-action authz review, no service key in client bundle (build check), headers, input validation errors.
- Accessibility pass (keyboard, focus, labels, contrast), performance pass (pagination on expenses/activity).
- Docs completed: `README.md`, `docs/PRODUCT_SPEC.md`, `docs/DATABASE.md`, `docs/SECURITY.md`, `docs/PRICING_DATA.md`, `.env.example`, `CHANGELOG.md`.
- Deployment guide for Supabase cloud + Vercel.

**Phase 1 acceptance mapping:** criteria 1–3 → M3/M4 · 4–7 → M5 · 8–9 → M6 · 10–11 → M7 · 12, 15 → M2/M10 · 13–14 → designed in M2, fully tested when planner/vendor roles exist (Phases 2–3) · 16–17 → all milestones · 18 → M5/M6 · 19 → M10 · 20 → M0/M10.

---

## 4. Later Phases (outline)

**Phase 2 — Planner workspace:** `planner_businesses`, `planner_team_members`, client CRM, weddings linked to a planner business, team roles (Owner/Manager/Coordinator/Read-only) in RLS, client vs vendor payment ledgers, margin per project, controlled client view, planner reports, calendar.

**Phase 3 — Vendor marketplace:** vendor onboarding + admin verification, profiles/services/packages, availability, public SEO routes (`/vendors/[city]/[category]`, `/vendors/[slug]`), enquiries → quotations (line items, versions) → accept → booking with `booking_terms_snapshots`, reviews only from completed bookings, vendor-scoped RLS (no access to budgets, guests, notes).

**Phase 4 — Growth:** guest list + CSV import/export, PDF reports, Urdu UI + RTL, email/WhatsApp notification providers (integration boundary first), online payments via hosted checkout, analytics, calendar sync, PWA.

---

## 5. Assumptions (safest conventional choices)

1. pnpm is the package manager.
2. Development uses local Supabase in Docker; a hosted project is only needed for deployment.
3. Timezone default `Asia/Karachi`; stored in UTC.
4. Contingency default 10% (range 5–10% suggested, user-editable 0–25%).
5. Estimates rounded to nearest PKR 1,000 by default (platform setting).
6. Phase 1 "Committed" comes from manually entered bookings, since the quotation workflow arrives in Phase 3.
7. Seed prices are placeholders, clearly labelled unverified, and must be reviewed by the platform team before launch.
8. Planner and vendor sign-up is allowed in Phase 1 but leads to a "pending / coming soon" state.

## 6. Open Decisions (please confirm)

1. **Financial definitions** in §2.4 — especially *Remaining = Budget − Projected total* (vs. Budget − Paid).
2. **Local Supabase via Docker** for development — OK, or do you already have a hosted Supabase project to use?
3. **Manual bookings in Phase 1** so the dashboard can show Committed — OK?
4. **Admin bootstrap:** first admin created by a seed script using an email you provide in `.env` (not committed).
