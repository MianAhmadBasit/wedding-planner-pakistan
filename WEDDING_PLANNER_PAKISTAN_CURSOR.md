# Wedding Planner Pakistan — Cursor Build Specification

> **Product:** Wedding Planner Pakistan  
> **Document:** Product Requirements + UX + Technical Build Specification  
> **Primary market:** Pakistan  
> **Currency:** Pakistani Rupee (PKR)  
> **Primary users:** Couples/families planning a wedding, professional wedding planners, vendors, and platform administrators.

---

## 1. Product Vision

Build a modern, responsive, full-stack wedding planning web application that helps Pakistani families plan weddings according to their **actual financial capacity**.

The product must do more than list wedding services. It should work as a practical financial planning and wedding-management system:

- Customers set a total wedding budget and plan events within it.
- The system estimates costs using editable Pakistan-market price ranges.
- Customers compare venues, catering, photography, decor, clothing, transport, and other services.
- Customers can track quotations, bookings, deposits, instalments, and remaining balances.
- Professional wedding planners manage multiple clients and events from one dashboard.
- Vendors can publish services, packages, availability, and quotations.
- Admins manage users, categories, locations, vendor verification, platform settings, and pricing data.

**Core promise:** Plan the wedding you can afford, understand every cost, and keep the entire process organised.

Do not promise that estimates are guaranteed market prices. All estimates must be labelled as indicative and editable.

---

## 2. Target Audience and Roles

### A. Customer / Couple / Family

A customer may be an individual, couple, or family member organising the wedding.

Needs:
- Set a realistic overall budget.
- Plan one or more wedding events.
- See estimated costs before making decisions.
- Allocate money across categories and events.
- Compare vendors and packages.
- Track payments and outstanding balances.
- Share the plan with family members.
- Receive alerts when spending approaches or exceeds the budget.

### B. Professional Wedding Planner

Needs:
- Manage multiple clients and weddings.
- Create wedding plans and event schedules.
- Add vendors, quotations, bookings, and expenses.
- Track client payments and vendor payments separately.
- Assign tasks to team members.
- Share progress and reports with clients.
- Monitor profit/margin on each client project.

### C. Vendor

Vendor examples:
- Marriage halls, marquees, hotels, and farmhouses
- Caterers
- Decorators and florists
- Photographers and videographers
- Bridal and groom wear boutiques
- Makeup artists and salons
- Mehndi artists
- DJs, sound, and lighting providers
- Transport and car rental services
- Invitation card and printing businesses
- Wedding favour and gift providers

Needs:
- Create a business profile.
- Add service packages and prices.
- Set service areas and availability.
- Receive customer enquiries.
- Submit quotations.
- Manage confirmed bookings.

### D. Super Admin

Needs:
- Manage all users and roles.
- Approve, suspend, or verify vendors.
- Manage service categories and locations.
- Configure price-estimate ranges.
- Review platform activity and reports.
- Manage featured listings and platform settings.
- Handle complaints and moderation.

---

## 3. Product Scope and Main Modules

Build the application as a modular platform. The MVP should prioritise budget planning, event planning, expense tracking, and planner workflows. Vendor marketplace features should be designed into the architecture and can be released in phases.

### Module 1 — Authentication and Onboarding

- Sign up and login with email/password.
- Add phone number; design the data model for Pakistani phone numbers (+92).
- Forgot/reset password.
- Role-based onboarding: Customer, Planner, Vendor.
- Customer onboarding collects:
  - Name
  - City
  - Wedding date or approximate date
  - Total budget
  - Number of expected guests
  - Events being planned
  - Preferred language
- Planner onboarding collects business name, service areas, contact information, and experience.
- Vendor onboarding collects business name, category, city, service areas, and contact details.
- Admin-created or approved roles must not be assignable by an untrusted client.

### Module 2 — Wedding Budget Calculator

This is the most important product feature.

Inputs:
- Total budget (PKR)
- City
- Guest count
- Number of events
- Event types
- Wedding style: Simple, Standard, Premium, Luxury
- Optional priorities: food, venue, photography, decor, clothing, etc.

Output:
- Estimated total cost.
- Recommended allocation by category.
- Cost per guest.
- Estimated event-wise budget.
- Planned vs. actual spending.
- Remaining budget.
- Warnings when the plan exceeds the available budget.

Users must be able to override every suggested allocation.

#### Suggested budget categories

1. Venue / hall / marquee
2. Catering and food
3. Stage and event decor
4. Photography and videography
5. Bridal clothing and accessories
6. Groom clothing and accessories
7. Makeup and salon
8. Jewellery
9. Invitations and printing
10. Transport and accommodation
11. Gifts, favours, and family expenses
12. Music, sound, and lighting
13. Wedding planner / coordination fee
14. Miscellaneous and contingency

The system must allow custom categories and category deletion where no transactions depend on them.

#### Budget allocation logic

- Start from the user's total budget.
- Use the selected city, event type, guest count, and wedding style to produce an indicative estimate.
- Calculate food estimates using per-person package prices multiplied by guests.
- Calculate fixed costs such as venue, photography, and decor separately.
- Show a suggested contingency reserve (default 5–10%, configurable).
- Never silently increase the user's budget.
- If estimated costs exceed the budget, show practical alternatives such as reducing guest count, selecting a lower package, reducing decor scope, or removing optional services.
- Do not make assumptions about family customs or mandatory expenses. Let customers customise the plan.

### Module 3 — Pakistan Wedding Cost Intelligence

Create an admin-managed pricing database. Do not hard-code market prices throughout the application.

Pricing records should support:
- Service category and subcategory
- City / region
- Low indicative price
- Typical indicative price
- High indicative price
- Unit (per guest, per event, per hour, per day, per item, or package)
- Package tier
- Effective date / last reviewed date
- Source or internal note
- Active/inactive status

Initial city support:
- Lahore
- Karachi
- Islamabad
- Rawalpindi
- Faisalabad
- Multan
- Gujranwala
- Sialkot
- Peshawar
- Quetta
- Other / custom city

**Important pricing rules:**
- Treat all initial prices as sample seed data until verified by the platform team.
- Do not present sample data as verified live quotations.
- Display a clear note: “Indicative estimate only. Actual prices depend on date, location, guest count, vendor, package, and availability.”
- Allow admins to update price ranges without a code deployment.
- Allow users to enter their own quotation or actual vendor price.
- Store price history so old wedding plans retain their original estimates.
- Avoid implying that one city's prices apply to all of Pakistan.

### Module 4 — Event Planner

Support multiple events under one wedding.

Common event types:
- Engagement
- Dholki
- Mayun
- Mehndi
- Baraat
- Nikah
- Walima
- Reception
- Custom event

For each event:
- Event name and type
- Date and start/end time
- Venue and address
- Expected guests
- Event-specific budget
- Event-specific vendors and services
- Checklist and tasks
- Notes and attachments
- Event status: Draft, Planning, Confirmed, Completed, Cancelled

A customer must be able to add, edit, reorder, and remove events.

### Module 5 — Expense and Payment Tracker

Track financial activity accurately.

Expense fields:
- Title
- Category
- Related event
- Vendor (optional)
- Amount (PKR)
- Due date
- Payment status
- Payment method
- Notes
- Receipt attachment
- Created by

Payment statuses:
- Unpaid
- Partially paid
- Paid
- Overdue
- Refunded
- Cancelled

Track separately:
- Customer payments to planner
- Customer payments to vendors
- Planner payments to vendors
- Planner service fees
- Refunds and adjustments

Dashboard calculations:
- Total budget
- Total estimated cost
- Total committed/booked cost
- Total actual expense
- Total paid
- Total outstanding
- Remaining budget

Do not confuse a quotation with an expense or a payment. Maintain separate records and clear financial definitions.

### Module 6 — Vendor Marketplace

Vendor listing cards should include:
- Business name
- Category
- City and service areas
- Description
- Images
- Starting price or price range (if provided)
- Packages
- Contact / enquiry action
- Verification status
- Customer reviews (only from genuine platform interactions)

Filters:
- City
- Category
- Price range
- Package tier
- Availability
- Verified vendors

Vendor profile:
- Business details
- Portfolio/gallery
- Services
- Packages and inclusions
- Exclusions and extra charges
- Service areas
- Availability calendar
- Enquiry form
- Reviews

Do not fabricate ratings, reviews, verification badges, or availability.

### Module 7 — Quotations and Bookings

Customer or planner can request a quotation from a vendor.

Workflow:
1. Customer submits an enquiry with event date, city, guest count, and requirements.
2. Vendor receives the enquiry.
3. Vendor submits a quotation with line items, inclusions, exclusions, validity date, and payment terms.
4. Customer/planner accepts, rejects, or requests changes.
5. Accepted quotation can be converted into a booking.
6. Booking records deposit, instalments, due dates, and final balance.
7. Booking status is tracked.

Booking statuses:
- Enquiry
- Quotation Sent
- Negotiation
- Confirmed
- Completed
- Cancelled

A booking must preserve the accepted quotation snapshot even if the vendor later edits their package.

### Module 8 — Tasks and Wedding Checklist

Provide ready-made editable templates, for example:
- Finalise budget
- Prepare guest list
- Shortlist venues
- Confirm venue
- Book caterer
- Book photographer
- Select outfits
- Finalise invitations
- Confirm transport
- Confirm event timeline
- Final vendor confirmations

Task fields:
- Task title
- Description
- Due date
- Assigned user
- Related event
- Priority
- Status
- Notes

Statuses: To Do, In Progress, Done.

Send in-app reminders for approaching due dates. Email/SMS/WhatsApp notifications can be integrated in a later phase.

### Module 9 — Guest List

- Add guests individually or import a CSV.
- Store guest name, phone (optional), family/group, event invitations, RSVP status, and notes.
- Track invited, confirmed, declined, and pending guests.
- Show total guest count by event.
- Avoid exposing guest contact information to vendors.
- Provide export to CSV.

### Module 10 — Planner CRM and Team Workspace

Planner dashboard:
- Total active weddings
- Upcoming events
- Pending client payments
- Pending vendor payments
- Tasks due
- Recent activity

Client workspace:
- Client profile
- Wedding overview
- Events
- Budget
- Expenses
- Vendors
- Quotations
- Bookings
- Tasks
- Guest list
- Shared files
- Activity log

Team features:
- Invite team members
- Assign tasks
- Role permissions (Owner, Manager, Coordinator, Read-only)
- Record who created or changed important financial records

### Module 11 — Reports

Customer reports:
- Budget summary
- Category-wise spending
- Event-wise spending
- Paid vs. outstanding
- Planned vs. actual
- Vendor booking summary

Planner reports:
- Client project summary
- Revenue and costs
- Outstanding client balances
- Vendor payment liabilities
- Project-level margin

Allow PDF and CSV export. Financial reports must be calculated from database records, not from values manually displayed in the UI.

---

## 4. Financial System and Calculation Requirements

All financial values must be stored as integer paisa or an appropriately precise decimal type. Never use floating-point arithmetic for money calculations.

- Display currency as `PKR` with readable formatting, e.g. `PKR 250,000`.
- Store currency code with financial records.
- Default currency: PKR.
- Support configurable rounding for estimates.
- Keep a clear distinction between:
  - Budget: amount customer can spend
  - Estimate: system's indicative expected cost
  - Quotation: vendor's offered price
  - Commitment: accepted booking value
  - Expense: actual incurred cost
  - Payment: money transferred
  - Balance: amount still due

Example:
- Customer budget: PKR 1,500,000
- Estimated cost: PKR 1,350,000
- Confirmed bookings: PKR 900,000
- Actual expenses: PKR 400,000
- Payments made: PKR 300,000

These are different metrics and must not be combined into one misleading “spent” number.

Budget health:
- On track: projected total is within budget.
- Near limit: projected total reaches a configurable threshold (default 90%).
- Over budget: projected total exceeds budget.

Use accessible text labels and icons, not colour alone, to communicate budget health.

---

## 5. User Experience and Design Direction

Create a premium, warm, modern wedding SaaS interface. It should feel trustworthy and financially clear rather than overly decorative.

### Design principles
- Mobile-first and fully responsive.
- Simple onboarding for non-technical Pakistani users.
- Clear PKR amounts and readable financial summaries.
- Fast navigation and low-friction forms.
- Consistent spacing, typography, and components.
- Accessible contrast, keyboard navigation, and form labels.
- Empty states with helpful next actions.
- Loading, success, error, and confirmation states for all important actions.

### Suggested visual identity
- Primary: Deep plum `#54243D`
- Secondary: Warm champagne `#D6B77A`
- Background: Soft ivory `#FAF8F5`
- Surface: White `#FFFFFF`
- Main text: Charcoal `#242126`
- Muted text: `#77717A`
- Success: accessible green
- Warning: accessible amber
- Danger: accessible red

Use colours consistently and verify contrast. Do not use gold text on white if contrast is insufficient.

### Typography
- Use a clean modern sans-serif such as Inter for English.
- Use a legible Urdu-compatible font for Urdu interface text.
- Support English and Urdu UI labels.
- Start with English as default, but architect for Urdu and RTL layout.

### Main navigation

Customer:
- Overview
- My Wedding
- Budget
- Events
- Vendors
- Bookings
- Expenses
- Guest List
- Checklist
- Reports
- Settings

Planner:
- Dashboard
- Clients
- Weddings
- Calendar
- Vendors
- Quotations
- Bookings
- Payments
- Tasks
- Reports
- Team
- Settings

Vendor:
- Dashboard
- Business Profile
- Services & Packages
- Enquiries
- Quotations
- Bookings
- Availability
- Reviews
- Settings

Admin:
- Overview
- Users
- Planners
- Vendors
- Categories
- Pricing Database
- Locations
- Reports
- Moderation
- Settings

---

## 6. Required Screens

Build these screens with polished responsive UI:

### Public website
1. Landing page
2. How it works
3. Wedding budget calculator preview
4. Vendor categories
5. Vendor search/results
6. Vendor detail page
7. Pricing disclaimer / FAQ
8. Login
9. Sign up

### Customer application
1. Onboarding wizard
2. Customer dashboard
3. Create wedding
4. Wedding overview
5. Budget setup and calculator
6. Budget category breakdown
7. Event list
8. Event detail
9. Expense list and add/edit expense
10. Payment tracker
11. Vendor discovery
12. Vendor detail and enquiry
13. Quotations
14. Booking details
15. Guest list
16. Checklist and task details
17. Reports
18. Settings and family sharing

### Planner application
1. Planner dashboard
2. Client list
3. Add client
4. Client workspace
5. Wedding project overview
6. Calendar
7. Quotations and bookings
8. Payment management
9. Team management
10. Reports

### Vendor application
1. Vendor dashboard
2. Profile editor
3. Service/package manager
4. Enquiry inbox
5. Quotation builder
6. Booking manager
7. Availability manager

### Admin application
1. Admin dashboard
2. User management
3. Vendor approval
4. Category manager
5. City manager
6. Pricing database editor
7. Reports and moderation

---

## 7. Recommended Technology Stack

Use a maintainable, production-oriented stack:

- **Framework:** Latest stable Next.js with App Router
- **Language:** TypeScript with strict mode
- **UI:** React
- **Styling:** Tailwind CSS
- **Components:** shadcn/ui (or equivalent accessible component primitives)
- **Icons:** Lucide
- **Backend / Database:** Supabase (PostgreSQL)
- **Authentication:** Supabase Auth
- **File storage:** Supabase Storage
- **Validation:** Zod
- **Forms:** React Hook Form
- **Charts:** Recharts
- **Date handling:** date-fns
- **Testing:** Vitest and Playwright
- **Deployment:** Vercel
- **Version control:** GitHub

Use current stable compatible package versions at implementation time. Do not invent package APIs. Check the installed package documentation when necessary.

If the repository already contains a working stack, inspect it first and preserve it unless there is a clear technical reason to change it.

---

## 8. Suggested Database Design

Use PostgreSQL with UUID primary keys, timestamps, foreign keys, indexes, and Row Level Security (RLS).

Core tables:

### Identity and access
- `profiles`: id, full_name, phone, avatar_url, preferred_language, created_at, updated_at
- `user_roles`: id, user_id, role, created_at
- `planner_businesses`: id, owner_id, business_name, description, city_id, contact_details, status
- `planner_team_members`: id, planner_business_id, user_id, team_role, invited_at, accepted_at
- `vendor_businesses`: id, owner_id, business_name, description, category_id, city_id, address, contact_details, verification_status

### Locations and categories
- `cities`: id, name, province, is_active
- `service_categories`: id, name, parent_id, description, is_active
- `service_areas`: id, business_id, city_id, coverage_notes

### Weddings and events
- `weddings`: id, owner_user_id, planner_business_id (nullable), title, wedding_date, city_id, guest_count, total_budget, currency, style, status
- `wedding_members`: id, wedding_id, user_id, member_role, invited_at
- `events`: id, wedding_id, event_type, title, starts_at, ends_at, venue_name, venue_address, guest_count, event_budget, status
- `wedding_tasks`: id, wedding_id, event_id (nullable), title, description, due_at, assigned_to, priority, status, created_by

### Budget and financial records
- `budget_categories`: id, wedding_id, name, category_type, planned_amount, sort_order
- `price_estimates`: id, category_id, city_id, package_tier, unit, low_amount, typical_amount, high_amount, effective_from, last_reviewed_at, source_note, is_active
- `budget_estimate_snapshots`: id, wedding_id, version, assumptions_json, estimated_total, created_at
- `expenses`: id, wedding_id, event_id, category_id, vendor_business_id, title, amount, expense_date, status, notes, created_by
- `payments`: id, wedding_id, expense_id (nullable), booking_id (nullable), payer_user_id, payee_type, payee_id, amount, payment_date, method, reference, status, created_by
- `financial_adjustments`: id, wedding_id, record_type, record_id, amount, reason, created_by

### Marketplace and booking
- `vendor_services`: id, vendor_business_id, category_id, title, description, starting_price, pricing_unit, is_active
- `vendor_packages`: id, vendor_service_id, name, description, price, inclusions_json, exclusions_json, is_active
- `vendor_availability`: id, vendor_business_id, date, status, notes
- `vendor_enquiries`: id, wedding_id, event_id, vendor_business_id, customer_user_id, requirements, event_date, status
- `quotations`: id, enquiry_id, vendor_business_id, total_amount, valid_until, terms, status, version
- `quotation_items`: id, quotation_id, title, description, quantity, unit_price, line_total
- `bookings`: id, wedding_id, event_id, vendor_business_id, quotation_id, agreed_amount, deposit_amount, balance_amount, status, confirmed_at
- `booking_terms_snapshots`: id, booking_id, quotation_snapshot_json, created_at
- `reviews`: id, booking_id, reviewer_user_id, vendor_business_id, rating, comment, moderation_status

### Guests, files, and audit
- `guests`: id, wedding_id, full_name, phone, group_name, notes
- `guest_event_invitations`: id, guest_id, event_id, rsvp_status
- `file_attachments`: id, wedding_id, owner_user_id, storage_path, file_name, mime_type, related_type, related_id
- `activity_logs`: id, actor_user_id, wedding_id, action, entity_type, entity_id, metadata_json, created_at
- `notifications`: id, user_id, title, body, type, read_at, created_at

Use migrations and seed scripts. Add appropriate indexes for foreign keys, status fields, city/category filters, dates, and common dashboard queries.

### Database integrity
- Use database constraints for valid amounts, statuses, and relationships.
- Prevent negative budgets, expenses, payments, and quotation line totals unless a properly modelled refund/adjustment is used.
- Use transactions for operations that update related financial records.
- Preserve accepted quotation details when converting to a booking.
- Store timestamps in UTC and display them in the user's local timezone.
- Store financial amounts consistently in paisa (integer) or PostgreSQL `numeric`; never floating point.

---

## 9. Security and Permissions

Security is a core requirement, not a final polish task.

- Enable RLS on every table containing user or business data.
- Customers can access only weddings they own or are authorised members of.
- Planners can access only clients/weddings explicitly assigned to their planner business.
- Team permissions must be enforced server-side and in database policies.
- Vendors can access only their own profile, services, enquiries, quotations, and bookings.
- Vendors must not access a customer's full budget, guest list, private notes, or unrelated expenses.
- Admin-only actions must be checked server-side.
- Never trust a role, price, amount, owner ID, or permission sent from the browser.
- Validate all inputs with Zod on the server.
- Use secure server actions/API routes and avoid exposing service-role keys.
- Use signed URLs or controlled access for private file attachments.
- Rate-limit authentication and public enquiry endpoints.
- Add audit logs for financial changes, role changes, vendor approval, and booking changes.
- Protect against XSS, CSRF where applicable, SQL injection, insecure direct object references, and mass assignment.
- Do not store card details. If online payments are added later, use a supported payment provider and hosted/tokenised checkout.

Before launch, test RLS with separate customer, planner, vendor, and admin accounts.

---

## 10. Key User Journeys

### Journey A — Customer creates a budget
1. Customer signs up.
2. Selects city and approximate wedding date.
3. Enters total budget and guest count.
4. Selects Mehndi, Baraat, Walima, or custom events.
5. System generates an indicative category allocation.
6. Customer edits the suggested amounts.
7. Customer saves the plan.
8. Dashboard shows budget health and next actions.

### Journey B — Customer books a vendor
1. Customer searches by city and service category.
2. Opens vendor profile and package.
3. Sends an enquiry with event requirements.
4. Vendor sends a quotation.
5. Customer reviews inclusions, exclusions, price, and terms.
6. Customer accepts quotation.
7. System creates a booking snapshot.
8. Customer records deposit and future payments.

### Journey C — Planner manages a client
1. Planner creates a client profile.
2. Planner creates or links a wedding project.
3. Planner sets budget, events, and tasks.
4. Planner adds vendors and quotations.
5. Planner records client receipts and vendor payments separately.
6. Planner shares a read-only or controlled-access progress view.
7. Planner exports a project report.

### Journey D — Vendor manages an enquiry
1. Vendor receives enquiry.
2. Vendor checks event date and requirements.
3. Vendor creates a quotation with line items.
4. Vendor submits quotation.
5. Vendor sees acceptance/rejection.
6. Confirmed booking appears in vendor dashboard.

---

## 11. Dashboard Requirements

### Customer dashboard
Top summary cards:
- Total wedding budget
- Estimated total
- Confirmed bookings
- Actual expenses
- Remaining budget

Other widgets:
- Budget allocation chart
- Spending by category
- Event timeline
- Upcoming tasks
- Pending payments
- Recent activity
- Suggested next steps

### Planner dashboard
- Active clients
- Upcoming events
- Total project value
- Client receivables
- Vendor payables
- Tasks due
- Recent client activity

### Vendor dashboard
- New enquiries
- Quotations awaiting response
- Confirmed bookings
- Upcoming service dates
- Revenue summary

### Admin dashboard
- Total users
- Active weddings
- Active planners
- Pending vendor approvals
- Active vendors
- Enquiries and bookings
- Pricing records needing review

All dashboard figures must be derived from authorised database queries.

---

## 12. Notifications

MVP:
- In-app notifications for new enquiries, quotation updates, booking status changes, task reminders, and payment due dates.

Later integrations:
- Email
- SMS
- WhatsApp Business API

Do not send marketing messages without appropriate consent. Notification preferences must be configurable.

---

## 13. SEO and Public Pages

Public pages should be search-engine friendly:
- `/`
- `/wedding-budget-calculator`
- `/wedding-planners`
- `/vendors`
- `/vendors/[city]`
- `/vendors/[city]/[category]`
- `/vendors/[slug]`
- `/wedding-cost-guide/[city]`
- `/about`
- `/contact`
- `/privacy-policy`
- `/terms`

Requirements:
- Server-rendered public content where appropriate.
- Unique metadata and canonical URLs.
- Sitemap and robots.txt.
- Open Graph metadata.
- Structured data only when it accurately reflects visible content.
- Useful, original city-specific guides; do not generate fake local pricing claims.
- Private dashboards and customer data must not be indexed.

---

## 14. Performance and Accessibility

- Responsive layouts for mobile, tablet, and desktop.
- Optimise images and use modern image formats.
- Paginate vendor results, guests, expenses, and activity feeds.
- Avoid loading all records into the browser.
- Add database indexes based on actual query patterns.
- Use skeleton loading states where appropriate.
- Meet WCAG-oriented accessibility basics: semantic headings, labels, keyboard navigation, visible focus, contrast, and accessible charts/tables.
- Provide useful empty, loading, error, and success states.
- Avoid unnecessary animation and oversized dashboards on mobile.

---

## 15. MVP Roadmap

### Phase 1 — Core Wedding Financial Planner
Must work end-to-end:
- Authentication and role-based access
- Customer onboarding
- Create wedding
- Multiple wedding events
- Budget calculator
- Editable Pakistan city/category estimate database
- Budget category allocation
- Expense tracker
- Payment tracker
- Customer dashboard
- Basic tasks/checklist
- Responsive UI
- RLS and automated tests

### Phase 2 — Professional Planner Workspace
- Planner onboarding
- Client CRM
- Multiple wedding projects
- Team members and permissions
- Client sharing
- Quotations and booking management
- Planner financial reports

### Phase 3 — Vendor Marketplace
- Vendor onboarding and verification
- Vendor profiles and packages
- Search and filters
- Enquiries and quotations
- Booking workflow
- Reviews linked to completed bookings

### Phase 4 — Growth and Automation
- Guest list CSV import/export
- PDF reports
- Urdu interface and RTL
- Email/WhatsApp integrations
- Online payments through a suitable provider
- Advanced analytics
- Calendar integrations
- Mobile/PWA improvements

Do not build every advanced feature before the Phase 1 financial workflow is stable.

---

## 16. Acceptance Criteria

The MVP is not complete until all of these are true:

1. A customer can register and create a wedding.
2. A customer can add multiple events.
3. A customer can enter a total budget and guest count.
4. The calculator generates a transparent, editable estimate.
5. The estimate uses the selected city and admin-managed price records.
6. Every estimate displays an indicative-price disclaimer.
7. A customer can change category allocations.
8. A customer can add, edit, and delete an expense.
9. A customer can record full and partial payments.
10. The dashboard correctly shows paid, outstanding, committed, actual, and remaining amounts.
11. Budget warnings work at configurable thresholds.
12. Customer A cannot access Customer B's wedding or files.
13. A vendor cannot access private customer financial information.
14. A planner can access only assigned client projects.
15. Admin-only operations are protected server-side.
16. Forms have validation and clear error messages.
17. Mobile navigation and key workflows work on small screens.
18. Important calculations have automated unit tests.
19. Core user journeys have end-to-end tests.
20. The project includes setup instructions, environment variable documentation, migrations, and seed data.

---

## 17. Development Instructions for Cursor

Act as a senior product engineer, solution architect, UI/UX designer, and QA engineer.

### Before coding
1. Inspect the complete existing repository.
2. Identify the framework, package manager, existing routes, components, and database setup.
3. Do not overwrite working code without understanding it.
4. Create a concise implementation plan.
5. Identify missing credentials and required environment variables.
6. Confirm the architecture and data model before implementing complex financial workflows.

### During implementation
- Build in small, working milestones.
- Use TypeScript strict mode.
- Keep components reusable and feature-oriented.
- Separate UI, business logic, database access, and validation.
- Use server-side authorisation for every protected operation.
- Add database migrations instead of relying on manual dashboard changes.
- Add seed data for categories, cities, and clearly labelled sample price ranges.
- Never fabricate verified vendors, customer reviews, quotations, or bookings.
- Use realistic demo data only in a clearly identified demo environment.
- Make all buttons and forms functional; do not leave decorative controls pretending to work.
- Add loading, empty, error, success, and confirmation states.
- Test calculations and permissions as features are implemented.
- Do not expose secrets in client-side code.

### Suggested build order
1. Repository inspection and architecture plan.
2. Design system, layout, and responsive navigation.
3. Database schema, migrations, seed data, and RLS.
4. Authentication and role-based onboarding.
5. Wedding and event CRUD.
6. Budget calculator and price-estimate engine.
7. Expense and payment tracker.
8. Customer dashboard and reports.
9. Task/checklist module.
10. Planner workspace.
11. Vendor marketplace and booking workflows.
12. Security review, tests, performance, and deployment documentation.

### Required project documentation
Create and maintain:
- `README.md` — setup, scripts, architecture, deployment
- `docs/PRODUCT_SPEC.md` — product requirements
- `docs/DATABASE.md` — schema and relationships
- `docs/SECURITY.md` — roles, RLS, and access policies
- `docs/PRICING_DATA.md` — pricing assumptions and update process
- `.env.example` — variable names only, no real secrets
- `CHANGELOG.md` — completed milestones and notable changes

### Cursor working rules
- Do not generate the entire application in one unreviewed code dump.
- First provide the repository assessment and phased implementation plan.
- Then implement Phase 1 completely, testing each milestone.
- If a requirement is ambiguous, make the safest conventional assumption and document it.
- If a feature requires a third-party credential, build the integration boundary and explain the setup instead of inventing credentials.
- Do not claim a feature is complete unless it is implemented and tested.
- At the end of each milestone, report files changed, migrations added, tests run, known issues, and the next milestone.

---

## 18. Product Success Metrics

Track:
- Number of completed customer wedding setups
- Percentage of customers who create a budget
- Percentage of budgets with at least one event
- Budget-to-actual variance
- Number of vendor enquiries
- Enquiry-to-booking conversion
- Planner active clients
- On-time task completion
- Returning users

Use privacy-conscious analytics and disclose tracking appropriately.

---

## 19. Final Product Standard

The finished application should feel like a reliable Pakistani wedding operations and financial planning platform—not merely a wedding checklist template.

Prioritise:
1. Financial accuracy and transparency.
2. Simple customer experience.
3. Trustworthy, editable Pakistan-specific estimates.
4. Strong privacy and role-based access.
5. Useful planner workflows.
6. A scalable vendor marketplace.

**Start with Phase 1. Inspect the repository, propose the implementation plan, and then build the core working product.**
