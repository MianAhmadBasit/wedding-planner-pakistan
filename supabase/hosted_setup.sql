-- =====================================================================
-- Wedding Planner Pakistan — complete database setup for a HOSTED
-- Supabase project (paste into Dashboard → SQL Editor → Run).
--
-- Generated from supabase/migrations/*.sql + supabase/seed.sql, in order.
-- Do not edit here: change the migration files and regenerate.
--
-- Run it ONCE on an EMPTY project. It runs in one transaction: if any
-- statement fails, nothing is created, so you can fix the issue and rerun.
--
-- The final section inserts SAMPLE (unverified) prices. Remove it if you
-- do not want placeholder prices in this project.
-- =====================================================================

begin;


-- #####################################################################
-- 20261223000001_foundation.sql
-- #####################################################################

-- =====================================================================
-- Wedding Planner Pakistan — Migration 1: foundation
-- Identity, roles, reference data (cities, categories), platform settings,
-- pricing database, planner/vendor business applications, RLS helpers.
-- Money is always stored as integer paisa (public.money_paisa). Never float.
-- =====================================================================

create schema if not exists private;
grant usage on schema private to anon, authenticated, service_role;

-- ---------------------------------------------------------------------
-- Domains and enums
-- ---------------------------------------------------------------------
-- 1 PKR = 100 paisa. Upper bound keeps values exact in JS numbers (2^53-1).
create domain public.money_paisa as bigint
  check (value >= 0 and value <= 9007199254740991);

create type public.app_role       as enum ('customer', 'planner', 'vendor', 'admin');
create type public.account_type   as enum ('customer', 'planner', 'vendor');
create type public.package_tier   as enum ('simple', 'standard', 'premium', 'luxury');
create type public.price_unit     as enum ('per_guest', 'per_event', 'per_hour', 'per_day', 'per_item', 'package');
create type public.business_status as enum ('pending', 'approved', 'rejected', 'suspended');
create type public.app_language   as enum ('en', 'ur');

-- ---------------------------------------------------------------------
-- Generic triggers
-- ---------------------------------------------------------------------
create or replace function private.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- Never trust created_by from the client.
create or replace function private.set_created_by()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := coalesce(auth.uid(), new.created_by);
  elsif tg_op = 'UPDATE' then
    new.created_by := old.created_by;
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------
-- Reference data: cities and service categories
-- ---------------------------------------------------------------------
create table public.cities (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name        text not null check (char_length(name) between 1 and 80),
  province    text,
  is_fallback boolean not null default false,   -- "Other / custom city"
  is_active   boolean not null default true,
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index cities_single_fallback on public.cities (is_fallback) where is_fallback;
create trigger cities_updated_at before update on public.cities
  for each row execute function private.set_updated_at();

create table public.service_categories (
  id                uuid primary key default gen_random_uuid(),
  key               text not null unique check (key ~ '^[a-z0-9_]+$'),
  name              text not null check (char_length(name) between 1 and 80),
  parent_id         uuid references public.service_categories (id) on delete restrict,
  description       text,
  -- Estimate engine hints (editable by admins, no deploy needed):
  applies_per_event boolean not null default false, -- cost repeats for every event
  is_optional       boolean not null default false, -- may be suggested for removal when over budget
  is_contingency    boolean not null default false, -- funded by contingency %, no price rows
  is_active         boolean not null default true,
  sort_order        integer not null default 0,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index service_categories_parent_idx on public.service_categories (parent_id);
create trigger service_categories_updated_at before update on public.service_categories
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------
-- Platform settings (key/value, admin-managed)
-- ---------------------------------------------------------------------
create table public.platform_settings (
  key         text primary key check (key ~ '^[a-z0-9_]+$'),
  value       jsonb not null,
  description text,
  updated_at  timestamptz not null default now(),
  updated_by  uuid references auth.users (id) on delete set null
);
create trigger platform_settings_updated_at before update on public.platform_settings
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------
-- Identity: profiles and roles
-- ---------------------------------------------------------------------
create table public.profiles (
  id                      uuid primary key references auth.users (id) on delete cascade,
  full_name               text check (char_length(full_name) <= 120),
  phone                   text check (phone is null or phone ~ '^\+[1-9][0-9]{7,14}$'), -- E.164, e.g. +923001234567
  avatar_url              text,
  preferred_language      public.app_language not null default 'en',
  city_id                 uuid references public.cities (id) on delete set null,
  account_type            public.account_type not null default 'customer',
  timezone                text not null default 'Asia/Karachi',
  notification_prefs      jsonb not null default '{"task_reminders": true, "payment_reminders": true, "marketing": false}'::jsonb,
  onboarding_completed_at timestamptz,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);
create index profiles_city_idx on public.profiles (city_id);
create trigger profiles_updated_at before update on public.profiles
  for each row execute function private.set_updated_at();

create table public.user_roles (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  role       public.app_role not null,
  created_at timestamptz not null default now(),
  granted_by uuid references auth.users (id) on delete set null,
  unique (user_id, role)
);
create index user_roles_role_idx on public.user_roles (role);

-- Role helpers ---------------------------------------------------------
create or replace function private.has_role(p_role public.app_role)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.user_roles
    where user_id = (select auth.uid()) and role = p_role
  );
$$;

create or replace function private.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select private.has_role('admin'::public.app_role);
$$;

-- Prevent users from editing protected profile columns directly.
create or replace function private.protect_profile_columns()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_setting('app.bypass_profile_guard', true) = 'on' then
    return new;
  end if;
  new.id := old.id;
  new.account_type := old.account_type;          -- changed only via RPC
  new.onboarding_completed_at := old.onboarding_completed_at;
  new.created_at := old.created_at;
  return new;
end $$;
create trigger profiles_protect before update on public.profiles
  for each row execute function private.protect_profile_columns();

-- New auth user => profile + customer role.
create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, nullif(left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120), ''));
  insert into public.user_roles (user_id, role) values (new.id, 'customer');
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- ---------------------------------------------------------------------
-- Pricing database (Module 3). Append-only for amounts: an edit creates a
-- new version and deactivates the old one, so saved plans keep history.
-- ---------------------------------------------------------------------
create table public.price_estimates (
  id               uuid primary key default gen_random_uuid(),
  category_id      uuid not null references public.service_categories (id) on delete restrict,
  city_id          uuid not null references public.cities (id) on delete restrict,
  package_tier     public.package_tier not null,
  unit             public.price_unit not null,
  low_amount       public.money_paisa not null,
  typical_amount   public.money_paisa not null,
  high_amount      public.money_paisa not null,
  currency         char(3) not null default 'PKR' check (currency = 'PKR'),
  effective_from   date not null default current_date,
  last_reviewed_at timestamptz,
  is_verified      boolean not null default false, -- false = sample / unverified
  source_note      text check (char_length(source_note) <= 500),
  is_active        boolean not null default true,
  previous_id      uuid references public.price_estimates (id) on delete set null,
  superseded_at    timestamptz,
  created_by       uuid references auth.users (id) on delete set null,
  created_at       timestamptz not null default now(),
  check (low_amount <= typical_amount and typical_amount <= high_amount)
);
create unique index price_estimates_one_active
  on public.price_estimates (category_id, city_id, package_tier) where is_active;
create index price_estimates_lookup_idx
  on public.price_estimates (city_id, package_tier, is_active);
create index price_estimates_category_idx on public.price_estimates (category_id);
create index price_estimates_review_idx on public.price_estimates (last_reviewed_at) where is_active;
create trigger price_estimates_created_by before insert or update on public.price_estimates
  for each row execute function private.set_created_by();

-- Amount columns are immutable; only status/review fields may change in place.
create or replace function private.price_estimates_immutable()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.category_id <> old.category_id or new.city_id <> old.city_id
     or new.package_tier <> old.package_tier or new.unit <> old.unit
     or new.low_amount <> old.low_amount or new.typical_amount <> old.typical_amount
     or new.high_amount <> old.high_amount or new.effective_from <> old.effective_from then
    raise exception 'Price amounts cannot be edited in place. Create a new version instead.'
      using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger price_estimates_guard before update on public.price_estimates
  for each row execute function private.price_estimates_immutable();

-- ---------------------------------------------------------------------
-- Planner / vendor businesses (applications in Phase 1; full features later)
-- ---------------------------------------------------------------------
create table public.planner_businesses (
  id               uuid primary key default gen_random_uuid(),
  owner_id         uuid not null references auth.users (id) on delete cascade,
  business_name    text not null check (char_length(business_name) between 2 and 120),
  description      text check (char_length(description) <= 2000),
  city_id          uuid references public.cities (id) on delete set null,
  phone            text check (phone is null or phone ~ '^\+[1-9][0-9]{7,14}$'),
  email            text check (email is null or char_length(email) <= 254),
  experience_years smallint check (experience_years between 0 and 80),
  status           public.business_status not null default 'pending',
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index planner_businesses_owner_idx on public.planner_businesses (owner_id);
create index planner_businesses_status_idx on public.planner_businesses (status);
create trigger planner_businesses_updated_at before update on public.planner_businesses
  for each row execute function private.set_updated_at();

create table public.vendor_businesses (
  id                  uuid primary key default gen_random_uuid(),
  owner_id            uuid not null references auth.users (id) on delete cascade,
  business_name       text not null check (char_length(business_name) between 2 and 120),
  description         text check (char_length(description) <= 2000),
  category_id         uuid references public.service_categories (id) on delete set null,
  city_id             uuid references public.cities (id) on delete set null,
  address             text check (char_length(address) <= 300),
  phone               text check (phone is null or phone ~ '^\+[1-9][0-9]{7,14}$'),
  email               text check (email is null or char_length(email) <= 254),
  verification_status public.business_status not null default 'pending',
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index vendor_businesses_owner_idx on public.vendor_businesses (owner_id);
create index vendor_businesses_status_idx on public.vendor_businesses (verification_status);
create index vendor_businesses_city_cat_idx on public.vendor_businesses (city_id, category_id);
create trigger vendor_businesses_updated_at before update on public.vendor_businesses
  for each row execute function private.set_updated_at();

create table public.service_areas (
  id                  uuid primary key default gen_random_uuid(),
  planner_business_id uuid references public.planner_businesses (id) on delete cascade,
  vendor_business_id  uuid references public.vendor_businesses (id) on delete cascade,
  city_id             uuid not null references public.cities (id) on delete cascade,
  coverage_notes      text check (char_length(coverage_notes) <= 300),
  check (num_nonnulls(planner_business_id, vendor_business_id) = 1)
);
create index service_areas_planner_idx on public.service_areas (planner_business_id);
create index service_areas_vendor_idx on public.service_areas (vendor_business_id);
create index service_areas_city_idx on public.service_areas (city_id);

-- Owners cannot self-approve.
create or replace function private.protect_business_status()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if private.is_admin() then
    return new;
  end if;
  if tg_table_name = 'planner_businesses' then
    if tg_op = 'INSERT' then new.status := 'pending'; else new.status := old.status; end if;
  else
    if tg_op = 'INSERT' then new.verification_status := 'pending';
    else new.verification_status := old.verification_status; end if;
  end if;
  new.owner_id := case when tg_op = 'INSERT' then (select auth.uid()) else old.owner_id end;
  return new;
end $$;
create trigger planner_businesses_protect before insert or update on public.planner_businesses
  for each row execute function private.protect_business_status();
create trigger vendor_businesses_protect before insert or update on public.vendor_businesses
  for each row execute function private.protect_business_status();

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.cities             enable row level security;
alter table public.service_categories enable row level security;
alter table public.platform_settings  enable row level security;
alter table public.profiles           enable row level security;
alter table public.user_roles         enable row level security;
alter table public.price_estimates    enable row level security;
alter table public.planner_businesses enable row level security;
alter table public.vendor_businesses  enable row level security;
alter table public.service_areas      enable row level security;

-- Public reference data: readable by everyone (needed by public calculator).
create policy cities_read on public.cities for select to anon, authenticated using (true);
create policy cities_admin_write on public.cities for all to authenticated
  using (private.is_admin()) with check (private.is_admin());

create policy categories_read on public.service_categories for select to anon, authenticated using (true);
create policy categories_admin_write on public.service_categories for all to authenticated
  using (private.is_admin()) with check (private.is_admin());

create policy settings_read on public.platform_settings for select to anon, authenticated using (true);
create policy settings_admin_write on public.platform_settings for all to authenticated
  using (private.is_admin()) with check (private.is_admin());

create policy prices_read_active on public.price_estimates for select to anon, authenticated
  using (is_active or private.is_admin());
create policy prices_admin_insert on public.price_estimates for insert to authenticated
  with check (private.is_admin());
create policy prices_admin_update on public.price_estimates for update to authenticated
  using (private.is_admin()) with check (private.is_admin());
-- No delete policy: price history is never deleted.

create policy profiles_read_own on public.profiles for select to authenticated
  using (id = (select auth.uid()) or private.is_admin());
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy roles_read_own on public.user_roles for select to authenticated
  using (user_id = (select auth.uid()) or private.is_admin());
-- No insert/update/delete policies: roles change only via security-definer RPCs.

create policy planner_biz_read on public.planner_businesses for select to authenticated
  using (owner_id = (select auth.uid()) or private.is_admin());
create policy planner_biz_insert on public.planner_businesses for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy planner_biz_update on public.planner_businesses for update to authenticated
  using (owner_id = (select auth.uid()) or private.is_admin())
  with check (owner_id = (select auth.uid()) or private.is_admin());

create policy vendor_biz_read on public.vendor_businesses for select to authenticated
  using (owner_id = (select auth.uid()) or private.is_admin());
create policy vendor_biz_insert on public.vendor_businesses for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy vendor_biz_update on public.vendor_businesses for update to authenticated
  using (owner_id = (select auth.uid()) or private.is_admin())
  with check (owner_id = (select auth.uid()) or private.is_admin());

create policy service_areas_read on public.service_areas for select to authenticated
  using (
    private.is_admin()
    or exists (select 1 from public.planner_businesses b where b.id = planner_business_id and b.owner_id = (select auth.uid()))
    or exists (select 1 from public.vendor_businesses b where b.id = vendor_business_id and b.owner_id = (select auth.uid()))
  );
create policy service_areas_write on public.service_areas for all to authenticated
  using (
    exists (select 1 from public.planner_businesses b where b.id = planner_business_id and b.owner_id = (select auth.uid()))
    or exists (select 1 from public.vendor_businesses b where b.id = vendor_business_id and b.owner_id = (select auth.uid()))
  )
  with check (
    exists (select 1 from public.planner_businesses b where b.id = planner_business_id and b.owner_id = (select auth.uid()))
    or exists (select 1 from public.vendor_businesses b where b.id = vendor_business_id and b.owner_id = (select auth.uid()))
  );

-- ---------------------------------------------------------------------
-- Grants (explicit; RLS still applies)
-- ---------------------------------------------------------------------
revoke all on public.cities, public.service_categories, public.platform_settings, public.price_estimates from anon;
grant select on public.cities, public.service_categories, public.platform_settings, public.price_estimates to anon;
grant select, insert, update, delete on public.cities, public.service_categories, public.platform_settings to authenticated;
grant select, insert, update on public.price_estimates to authenticated;
revoke all on public.profiles, public.user_roles, public.planner_businesses, public.vendor_businesses, public.service_areas from anon;
grant select, update on public.profiles to authenticated;
grant select on public.user_roles to authenticated;
grant select, insert, update on public.planner_businesses, public.vendor_businesses to authenticated;
grant select, insert, update, delete on public.service_areas to authenticated;

grant execute on function private.has_role(public.app_role), private.is_admin() to anon, authenticated;

-- ---------------------------------------------------------------------
-- Reference data (production-safe; not sample prices)
-- ---------------------------------------------------------------------
insert into public.cities (slug, name, province, is_fallback, sort_order) values
  ('lahore',     'Lahore',     'Punjab',                 false, 1),
  ('karachi',    'Karachi',    'Sindh',                  false, 2),
  ('islamabad',  'Islamabad',  'Islamabad Capital Territory', false, 3),
  ('rawalpindi', 'Rawalpindi', 'Punjab',                 false, 4),
  ('faisalabad', 'Faisalabad', 'Punjab',                 false, 5),
  ('multan',     'Multan',     'Punjab',                 false, 6),
  ('gujranwala', 'Gujranwala', 'Punjab',                 false, 7),
  ('sialkot',    'Sialkot',    'Punjab',                 false, 8),
  ('peshawar',   'Peshawar',   'Khyber Pakhtunkhwa',     false, 9),
  ('quetta',     'Quetta',     'Balochistan',            false, 10),
  ('other',      'Other / custom city', null,            true,  99);

insert into public.service_categories (key, name, applies_per_event, is_optional, is_contingency, sort_order) values
  ('venue',           'Venue / hall / marquee',                true,  false, false, 1),
  ('catering',        'Catering and food',                     true,  false, false, 2),
  ('decor',           'Stage and event decor',                 true,  false, false, 3),
  ('photography',     'Photography and videography',           true,  false, false, 4),
  ('bridal_clothing', 'Bridal clothing and accessories',       false, false, false, 5),
  ('groom_clothing',  'Groom clothing and accessories',        false, false, false, 6),
  ('makeup',          'Makeup and salon',                      true,  false, false, 7),
  ('jewellery',       'Jewellery',                             false, true,  false, 8),
  ('invitations',     'Invitations and printing',              false, false, false, 9),
  ('transport',       'Transport and accommodation',           true,  true,  false, 10),
  ('gifts',           'Gifts, favours, and family expenses',   false, true,  false, 11),
  ('music',           'Music, sound, and lighting',            true,  true,  false, 12),
  ('planner_fee',     'Wedding planner / coordination fee',    false, true,  false, 13),
  ('contingency',     'Miscellaneous and contingency',         false, false, true,  14);

insert into public.platform_settings (key, value, description) values
  ('contingency_default_pct',   '10',     'Default contingency reserve, percent of estimate (suggested 5–10).'),
  ('budget_near_threshold_pct', '90',     'Projected spend at or above this percent of budget shows "Near limit".'),
  ('estimate_rounding_paisa',   '100000', 'Round each estimate line to this many paisa (100000 = PKR 1,000).'),
  ('reminder_days_tasks',       '3',      'Create in-app reminders for tasks due within N days.'),
  ('reminder_days_payments',    '7',      'Create in-app reminders for payments due within N days.');


-- #####################################################################
-- 20261223000002_weddings.sql
-- #####################################################################

-- =====================================================================
-- Migration 2: weddings, members, invitations, events, budget categories,
-- estimate snapshots, tasks/checklist.
-- =====================================================================

create type public.wedding_status as enum ('planning', 'completed', 'cancelled', 'archived');
create type public.member_role    as enum ('owner', 'editor', 'viewer');
create type public.event_type     as enum ('engagement', 'dholki', 'mayun', 'mehndi', 'baraat', 'nikah', 'walima', 'reception', 'custom');
create type public.event_status   as enum ('draft', 'planning', 'confirmed', 'completed', 'cancelled');
create type public.task_status    as enum ('todo', 'in_progress', 'done');
create type public.task_priority  as enum ('low', 'medium', 'high');
create type public.category_type  as enum ('system', 'custom');

-- ---------------------------------------------------------------------
-- Weddings
-- ---------------------------------------------------------------------
create table public.weddings (
  id                  uuid primary key default gen_random_uuid(),
  owner_user_id       uuid not null references auth.users (id) on delete cascade,
  planner_business_id uuid references public.planner_businesses (id) on delete set null, -- Phase 2
  title               text not null check (char_length(title) between 1 and 120),
  wedding_date        date,
  date_is_approximate boolean not null default false,
  city_id             uuid references public.cities (id) on delete set null,
  custom_city_name    text check (char_length(custom_city_name) <= 80),
  guest_count         integer not null default 0 check (guest_count between 0 and 100000),
  total_budget        public.money_paisa not null default 0,
  currency            char(3) not null default 'PKR' check (currency = 'PKR'),
  style               public.package_tier not null default 'standard',
  status              public.wedding_status not null default 'planning',
  near_threshold_pct  smallint check (near_threshold_pct between 50 and 100), -- null => platform default
  contingency_pct     numeric(5,2) check (contingency_pct between 0 and 25),  -- null => platform default
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index weddings_owner_idx on public.weddings (owner_user_id);
create index weddings_planner_idx on public.weddings (planner_business_id);
create index weddings_city_idx on public.weddings (city_id);
create index weddings_status_idx on public.weddings (status);
create trigger weddings_updated_at before update on public.weddings
  for each row execute function private.set_updated_at();

create table public.wedding_members (
  id          uuid primary key default gen_random_uuid(),
  wedding_id  uuid not null references public.weddings (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  member_role public.member_role not null,
  invited_by  uuid references auth.users (id) on delete set null,
  invited_at  timestamptz not null default now(),
  unique (wedding_id, user_id)
);
create index wedding_members_user_idx on public.wedding_members (user_id);
create unique index wedding_members_one_owner on public.wedding_members (wedding_id) where member_role = 'owner';

-- Membership helpers (security definer to avoid RLS recursion) -----------
create or replace function private.wedding_role(p_wedding_id uuid)
returns public.member_role language sql stable security definer set search_path = '' as $$
  select member_role from public.wedding_members
  where wedding_id = p_wedding_id and user_id = (select auth.uid());
$$;

create or replace function private.can_view_wedding(p_wedding_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.wedding_members
                 where wedding_id = p_wedding_id and user_id = (select auth.uid()));
$$;

create or replace function private.can_edit_wedding(p_wedding_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.wedding_members
                 where wedding_id = p_wedding_id and user_id = (select auth.uid())
                   and member_role in ('owner', 'editor'));
$$;

create or replace function private.is_wedding_owner(p_wedding_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.wedding_members
                 where wedding_id = p_wedding_id and user_id = (select auth.uid())
                   and member_role = 'owner');
$$;

create or replace function private.shares_wedding_with(p_user_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.wedding_members a
    join public.wedding_members b on b.wedding_id = a.wedding_id
    where a.user_id = (select auth.uid()) and b.user_id = p_user_id
  );
$$;

grant execute on function private.wedding_role(uuid), private.can_view_wedding(uuid),
  private.can_edit_wedding(uuid), private.is_wedding_owner(uuid), private.shares_wedding_with(uuid)
  to authenticated;

-- Wedding members can see each other's display name (task assignees).
create policy profiles_read_co_members on public.profiles for select to authenticated
  using (private.shares_wedding_with(id));

-- Owner/server-controlled columns on weddings.
create or replace function private.protect_wedding_columns()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.owner_user_id := coalesce((select auth.uid()), new.owner_user_id);
    new.planner_business_id := null; -- linked only by planner workflow (Phase 2)
  else
    new.owner_user_id := old.owner_user_id;
    new.planner_business_id := old.planner_business_id;
    new.created_at := old.created_at;
  end if;
  return new;
end $$;
create trigger weddings_protect before insert or update on public.weddings
  for each row execute function private.protect_wedding_columns();

-- ---------------------------------------------------------------------
-- Invitations (family sharing)
-- ---------------------------------------------------------------------
create table public.wedding_invitations (
  id          uuid primary key default gen_random_uuid(),
  wedding_id  uuid not null references public.weddings (id) on delete cascade,
  email       text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 254),
  member_role public.member_role not null check (member_role in ('editor', 'viewer')),
  token       uuid not null unique default gen_random_uuid(),
  invited_by  uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default (now() + interval '14 days'),
  accepted_at timestamptz,
  accepted_by uuid references auth.users (id) on delete set null,
  revoked_at  timestamptz
);
create index wedding_invitations_wedding_idx on public.wedding_invitations (wedding_id);
create unique index wedding_invitations_open_unique
  on public.wedding_invitations (wedding_id, lower(email)) where accepted_at is null and revoked_at is null;

-- ---------------------------------------------------------------------
-- Events
-- ---------------------------------------------------------------------
create table public.events (
  id            uuid primary key default gen_random_uuid(),
  wedding_id    uuid not null references public.weddings (id) on delete cascade,
  event_type    public.event_type not null,
  title         text not null check (char_length(title) between 1 and 120),
  starts_at     timestamptz,
  ends_at       timestamptz,
  venue_name    text check (char_length(venue_name) <= 160),
  venue_address text check (char_length(venue_address) <= 300),
  guest_count   integer check (guest_count between 0 and 100000), -- null => wedding guest count
  event_budget  public.money_paisa,                                  -- null => not set
  status        public.event_status not null default 'draft',
  notes         text check (char_length(notes) <= 4000),
  sort_order    integer not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at > starts_at)
);
create index events_wedding_idx on public.events (wedding_id, sort_order);
create index events_starts_idx on public.events (starts_at);
create trigger events_updated_at before update on public.events
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------
-- Budget categories (per wedding) and estimate snapshots
-- ---------------------------------------------------------------------
create table public.budget_categories (
  id                  uuid primary key default gen_random_uuid(),
  wedding_id          uuid not null references public.weddings (id) on delete cascade,
  service_category_id uuid references public.service_categories (id) on delete set null,
  name                text not null check (char_length(name) between 1 and 80),
  category_type       public.category_type not null default 'custom',
  planned_amount      public.money_paisa not null default 0,  -- user's allocation
  estimated_amount    public.money_paisa,                     -- from latest applied estimate
  is_priority         boolean not null default false,
  sort_order          integer not null default 0,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (wedding_id, name)
);
create index budget_categories_wedding_idx on public.budget_categories (wedding_id, sort_order);
create trigger budget_categories_updated_at before update on public.budget_categories
  for each row execute function private.set_updated_at();

create table public.budget_estimate_snapshots (
  id               uuid primary key default gen_random_uuid(),
  wedding_id       uuid not null references public.weddings (id) on delete cascade,
  version          integer not null check (version > 0),
  assumptions_json jsonb not null,  -- inputs: city, guests, events, style, contingency, rounding...
  lines_json       jsonb not null,  -- per category: price_estimate_id, unit, rate, qty, amounts
  estimated_total  public.money_paisa not null,
  created_by       uuid references auth.users (id) on delete set null,
  created_at       timestamptz not null default now(),
  unique (wedding_id, version)
);
create index budget_estimate_snapshots_wedding_idx on public.budget_estimate_snapshots (wedding_id, version desc);
create trigger budget_estimate_snapshots_created_by before insert on public.budget_estimate_snapshots
  for each row execute function private.set_created_by();

-- Snapshots are immutable.
create or replace function private.reject_change()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'This record cannot be changed.' using errcode = 'P0001';
end $$;
create trigger budget_estimate_snapshots_immutable before update on public.budget_estimate_snapshots
  for each row execute function private.reject_change();

-- ---------------------------------------------------------------------
-- Tasks / checklist
-- ---------------------------------------------------------------------
create table public.task_templates (
  id                 uuid primary key default gen_random_uuid(),
  title              text not null check (char_length(title) between 1 and 160),
  description        text check (char_length(description) <= 1000),
  days_before_wedding integer check (days_before_wedding between 0 and 730),
  priority           public.task_priority not null default 'medium',
  sort_order         integer not null default 0,
  is_active          boolean not null default true
);

create table public.wedding_tasks (
  id           uuid primary key default gen_random_uuid(),
  wedding_id   uuid not null references public.weddings (id) on delete cascade,
  event_id     uuid references public.events (id) on delete set null,
  title        text not null check (char_length(title) between 1 and 160),
  description  text check (char_length(description) <= 2000),
  due_date     date,
  assigned_to  uuid references auth.users (id) on delete set null,
  priority     public.task_priority not null default 'medium',
  status       public.task_status not null default 'todo',
  notes        text check (char_length(notes) <= 4000),
  completed_at timestamptz,
  sort_order   integer not null default 0,
  created_by   uuid references auth.users (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index wedding_tasks_wedding_idx on public.wedding_tasks (wedding_id, status, due_date);
create index wedding_tasks_assignee_idx on public.wedding_tasks (assigned_to, status, due_date);
create index wedding_tasks_event_idx on public.wedding_tasks (event_id);
create trigger wedding_tasks_updated_at before update on public.wedding_tasks
  for each row execute function private.set_updated_at();
create trigger wedding_tasks_created_by before insert or update on public.wedding_tasks
  for each row execute function private.set_created_by();

-- Same-wedding integrity for child rows that reference an event.
create or replace function private.check_event_same_wedding()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.event_id is not null and not exists (
    select 1 from public.events e where e.id = new.event_id and e.wedding_id = new.wedding_id
  ) then
    raise exception 'Event does not belong to this wedding.' using errcode = 'P0001';
  end if;
  return new;
end $$;

create or replace function private.wedding_tasks_validate()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is not null and not private.can_edit_wedding(new.wedding_id) then
    raise exception 'new row violates row-level security policy' using errcode = '42501';
  end if;
  if new.assigned_to is not null and not exists (
    select 1 from public.wedding_members m where m.wedding_id = new.wedding_id and m.user_id = new.assigned_to
  ) then
    raise exception 'Tasks can only be assigned to members of this wedding.' using errcode = 'P0001';
  end if;
  if new.status = 'done' and (tg_op = 'INSERT' or old.status <> 'done') then
    new.completed_at := now();
  elsif new.status <> 'done' then
    new.completed_at := null;
  end if;
  return new;
end $$;
create trigger wedding_tasks_event_check before insert or update on public.wedding_tasks
  for each row execute function private.check_event_same_wedding();
create trigger wedding_tasks_validate before insert or update on public.wedding_tasks
  for each row execute function private.wedding_tasks_validate();

-- ---------------------------------------------------------------------
-- On wedding creation: owner membership, budget categories, checklist.
-- ---------------------------------------------------------------------
create or replace function private.on_wedding_created()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.wedding_members (wedding_id, user_id, member_role, invited_by)
  values (new.id, new.owner_user_id, 'owner', new.owner_user_id);

  insert into public.budget_categories (wedding_id, service_category_id, name, category_type, sort_order)
  select new.id, c.id, c.name, 'system', c.sort_order
  from public.service_categories c
  where c.is_active and c.parent_id is null;

  insert into public.wedding_tasks (wedding_id, title, description, due_date, priority, sort_order, created_by)
  select new.id, t.title, t.description,
         case when new.wedding_date is not null and t.days_before_wedding is not null
              then new.wedding_date - t.days_before_wedding end,
         t.priority, t.sort_order, new.owner_user_id
  from public.task_templates t
  where t.is_active;
  return new;
end $$;
create trigger weddings_after_insert after insert on public.weddings
  for each row execute function private.on_wedding_created();

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.weddings                  enable row level security;
alter table public.wedding_members           enable row level security;
alter table public.wedding_invitations       enable row level security;
alter table public.events                    enable row level security;
alter table public.budget_categories         enable row level security;
alter table public.budget_estimate_snapshots enable row level security;
alter table public.task_templates            enable row level security;
alter table public.wedding_tasks             enable row level security;

create policy weddings_select on public.weddings for select to authenticated
  using (private.can_view_wedding(id) or owner_user_id = (select auth.uid()));
create policy weddings_insert on public.weddings for insert to authenticated
  with check (owner_user_id = (select auth.uid()));
create policy weddings_update on public.weddings for update to authenticated
  using (private.can_edit_wedding(id)) with check (private.can_edit_wedding(id));
create policy weddings_delete on public.weddings for delete to authenticated
  using (private.is_wedding_owner(id));

create policy members_select on public.wedding_members for select to authenticated
  using (private.can_view_wedding(wedding_id));
create policy members_update on public.wedding_members for update to authenticated
  using (private.is_wedding_owner(wedding_id) and member_role <> 'owner')
  with check (private.is_wedding_owner(wedding_id) and member_role <> 'owner');
create policy members_delete on public.wedding_members for delete to authenticated
  using ((private.is_wedding_owner(wedding_id) and member_role <> 'owner')
         or (user_id = (select auth.uid()) and member_role <> 'owner'));
-- Inserts happen only via trigger / accept_wedding_invitation().

create policy invitations_owner_all on public.wedding_invitations for all to authenticated
  using (private.is_wedding_owner(wedding_id)) with check (private.is_wedding_owner(wedding_id));

create policy events_select on public.events for select to authenticated
  using (private.can_view_wedding(wedding_id));
create policy events_write on public.events for all to authenticated
  using (private.can_edit_wedding(wedding_id)) with check (private.can_edit_wedding(wedding_id));

create policy budget_categories_select on public.budget_categories for select to authenticated
  using (private.can_view_wedding(wedding_id));
create policy budget_categories_write on public.budget_categories for all to authenticated
  using (private.can_edit_wedding(wedding_id)) with check (private.can_edit_wedding(wedding_id));

create policy snapshots_select on public.budget_estimate_snapshots for select to authenticated
  using (private.can_view_wedding(wedding_id));
create policy snapshots_insert on public.budget_estimate_snapshots for insert to authenticated
  with check (private.can_edit_wedding(wedding_id));

create policy task_templates_read on public.task_templates for select to authenticated using (true);
create policy task_templates_admin on public.task_templates for all to authenticated
  using (private.is_admin()) with check (private.is_admin());

create policy tasks_select on public.wedding_tasks for select to authenticated
  using (private.can_view_wedding(wedding_id));
create policy tasks_write on public.wedding_tasks for all to authenticated
  using (private.can_edit_wedding(wedding_id)) with check (private.can_edit_wedding(wedding_id));

revoke all on public.weddings, public.wedding_members, public.wedding_invitations, public.events,
  public.budget_categories, public.budget_estimate_snapshots, public.task_templates, public.wedding_tasks from anon;
grant select, insert, update, delete on public.weddings, public.wedding_invitations, public.events,
  public.budget_categories, public.task_templates, public.wedding_tasks to authenticated;
grant select, update, delete on public.wedding_members to authenticated;
grant select, insert on public.budget_estimate_snapshots to authenticated;

-- ---------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------

-- Create a wedding with its events in one transaction (security invoker: RLS applies).
create or replace function public.create_wedding(
  p_title text,
  p_wedding_date date,
  p_date_is_approximate boolean,
  p_city_id uuid,
  p_custom_city_name text,
  p_guest_count integer,
  p_total_budget bigint,
  p_style public.package_tier,
  p_events jsonb  -- [{ "event_type": "mehndi", "title": "Mehndi", "starts_at": null }]
) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  v_id uuid;
  v_event jsonb;
  v_i integer := 0;
begin
  if (select auth.uid()) is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;
  if p_events is not null and jsonb_typeof(p_events) <> 'array' then
    raise exception 'Events must be a list' using errcode = '22023';
  end if;

  insert into public.weddings (owner_user_id, title, wedding_date, date_is_approximate, city_id,
                               custom_city_name, guest_count, total_budget, style)
  values ((select auth.uid()), p_title, p_wedding_date, coalesce(p_date_is_approximate, false), p_city_id,
          nullif(trim(p_custom_city_name), ''), p_guest_count, p_total_budget, p_style)
  returning id into v_id;

  for v_event in select * from jsonb_array_elements(coalesce(p_events, '[]'::jsonb)) loop
    v_i := v_i + 1;
    insert into public.events (wedding_id, event_type, title, starts_at, sort_order, status)
    values (v_id, (v_event ->> 'event_type')::public.event_type,
            coalesce(nullif(trim(v_event ->> 'title'), ''), initcap(v_event ->> 'event_type')),
            nullif(v_event ->> 'starts_at', '')::timestamptz, v_i, 'planning');
  end loop;

  return v_id;
end $$;
revoke execute on function public.create_wedding(text, date, boolean, uuid, text, integer, bigint, public.package_tier, jsonb) from public, anon;
grant execute on function public.create_wedding(text, date, boolean, uuid, text, integer, bigint, public.package_tier, jsonb) to authenticated;

-- Complete onboarding: profile basics + account type (never admin).
create or replace function public.complete_onboarding(
  p_full_name text,
  p_phone text,
  p_city_id uuid,
  p_language public.app_language,
  p_account_type public.account_type
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;
  perform set_config('app.bypass_profile_guard', 'on', true);
  update public.profiles
     set full_name = nullif(left(trim(p_full_name), 120), ''),
         phone = nullif(trim(p_phone), ''),
         city_id = p_city_id,
         preferred_language = coalesce(p_language, 'en'),
         account_type = coalesce(p_account_type, 'customer'),
         onboarding_completed_at = coalesce(onboarding_completed_at, now())
   where id = v_uid;
  perform set_config('app.bypass_profile_guard', 'off', true);

  if p_account_type in ('planner', 'vendor') then
    insert into public.user_roles (user_id, role)
    values (v_uid, p_account_type::text::public.app_role)
    on conflict (user_id, role) do nothing;
  end if;
end $$;
revoke execute on function public.complete_onboarding(text, text, uuid, public.app_language, public.account_type) from public, anon;
grant execute on function public.complete_onboarding(text, text, uuid, public.app_language, public.account_type) to authenticated;

-- Save a new estimate snapshot and (optionally) apply it to categories atomically.
-- p_lines: [{ "budget_category_id": uuid, "estimated_amount": int, "planned_amount": int|null }]
create or replace function public.save_budget_estimate(
  p_wedding_id uuid,
  p_assumptions jsonb,
  p_lines jsonb,
  p_estimated_total bigint,
  p_apply_to_plan boolean
) returns integer
language plpgsql security invoker set search_path = '' as $$
declare
  v_version integer;
  v_line jsonb;
begin
  if not private.can_edit_wedding(p_wedding_id) then
    raise exception 'You do not have permission to edit this budget.' using errcode = '42501';
  end if;
  if jsonb_typeof(p_lines) <> 'array' then
    raise exception 'Invalid estimate lines' using errcode = '22023';
  end if;

  -- Serialise concurrent saves for this wedding.
  perform 1 from public.weddings where id = p_wedding_id for update;

  select coalesce(max(version), 0) + 1 into v_version
  from public.budget_estimate_snapshots where wedding_id = p_wedding_id;

  insert into public.budget_estimate_snapshots (wedding_id, version, assumptions_json, lines_json, estimated_total)
  values (p_wedding_id, v_version, p_assumptions, p_lines, p_estimated_total);

  for v_line in select * from jsonb_array_elements(p_lines) loop
    if v_line ? 'budget_category_id' and nullif(v_line ->> 'budget_category_id', '') is not null then
      update public.budget_categories
         set estimated_amount = (v_line ->> 'estimated_amount')::bigint,
             planned_amount = case
               when p_apply_to_plan and v_line ? 'planned_amount' and v_line ->> 'planned_amount' is not null
               then (v_line ->> 'planned_amount')::bigint
               else planned_amount end
       where id = (v_line ->> 'budget_category_id')::uuid
         and wedding_id = p_wedding_id;
    end if;
  end loop;

  return v_version;
end $$;
revoke execute on function public.save_budget_estimate(uuid, jsonb, jsonb, bigint, boolean) from public, anon;
grant execute on function public.save_budget_estimate(uuid, jsonb, jsonb, bigint, boolean) to authenticated;

-- Reorder events in one statement.
create or replace function public.reorder_events(p_wedding_id uuid, p_event_ids uuid[])
returns void language plpgsql security invoker set search_path = '' as $$
begin
  if not private.can_edit_wedding(p_wedding_id) then
    raise exception 'You do not have permission to edit this wedding.' using errcode = '42501';
  end if;
  update public.events e
     set sort_order = o.ord
    from unnest(p_event_ids) with ordinality as o(id, ord)
   where e.id = o.id and e.wedding_id = p_wedding_id;
end $$;
revoke execute on function public.reorder_events(uuid, uuid[]) from public, anon;
grant execute on function public.reorder_events(uuid, uuid[]) to authenticated;

-- Invitation preview for the invitee (only if signed-in email matches).
create or replace function public.get_wedding_invitation(p_token uuid)
returns table (wedding_id uuid, wedding_title text, member_role public.member_role,
               inviter_name text, expires_at timestamptz, is_valid boolean)
language sql stable security definer set search_path = '' as $$
  select i.wedding_id, w.title, i.member_role, p.full_name, i.expires_at,
         (i.accepted_at is null and i.revoked_at is null and i.expires_at > now()) as is_valid
  from public.wedding_invitations i
  join public.weddings w on w.id = i.wedding_id
  left join public.profiles p on p.id = i.invited_by
  where i.token = p_token
    and lower(i.email) = lower(coalesce((select auth.jwt() ->> 'email'), ''));
$$;
revoke execute on function public.get_wedding_invitation(uuid) from public, anon;
grant execute on function public.get_wedding_invitation(uuid) to authenticated;

create or replace function public.accept_wedding_invitation(p_token uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_inv public.wedding_invitations%rowtype;
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;
  select * into v_inv from public.wedding_invitations where token = p_token for update;
  if not found or lower(v_inv.email) <> lower(coalesce((select auth.jwt() ->> 'email'), '')) then
    raise exception 'Invitation not found for this account.' using errcode = 'P0002';
  end if;
  if v_inv.accepted_at is not null or v_inv.revoked_at is not null or v_inv.expires_at <= now() then
    raise exception 'This invitation is no longer valid.' using errcode = 'P0001';
  end if;

  insert into public.wedding_members (wedding_id, user_id, member_role, invited_by)
  values (v_inv.wedding_id, v_uid, v_inv.member_role, v_inv.invited_by)
  on conflict (wedding_id, user_id) do nothing;

  update public.wedding_invitations set accepted_at = now(), accepted_by = v_uid where id = v_inv.id;
  return v_inv.wedding_id;
end $$;
revoke execute on function public.accept_wedding_invitation(uuid) from public, anon;
grant execute on function public.accept_wedding_invitation(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Checklist templates (reference data)
-- ---------------------------------------------------------------------
insert into public.task_templates (title, description, days_before_wedding, priority, sort_order) values
  ('Finalise budget',             'Agree the total amount you can spend and the main priorities.', 180, 'high',   1),
  ('Prepare guest list',          'Draft the guest list per event to firm up guest counts.',        160, 'high',   2),
  ('Shortlist venues',            'Compare 3–5 venues on price, capacity, and availability.',       150, 'high',   3),
  ('Confirm venue',               'Book the venue and record the deposit.',                         120, 'high',   4),
  ('Book caterer',                'Confirm menu, per-head price, and guest guarantee.',             110, 'high',   5),
  ('Book photographer',           'Confirm coverage, deliverables, and payment terms.',             100, 'medium', 6),
  ('Select outfits',              'Finalise outfits and fittings for each event.',                   90, 'medium', 7),
  ('Finalise invitations',        'Approve the design and print or send invitations.',               60, 'medium', 8),
  ('Confirm transport',           'Arrange cars and any guest accommodation.',                       30, 'medium', 9),
  ('Confirm event timeline',      'Share the schedule for each event with family and vendors.',      14, 'medium', 10),
  ('Final vendor confirmations',  'Re-confirm times, addresses, and balances with every vendor.',      7, 'high',   11);


-- #####################################################################
-- 20261223000003_finance.sql
-- #####################################################################

-- =====================================================================
-- Migration 3: financial records.
--   Budget      weddings.total_budget          (what the family can spend)
--   Estimate    budget_estimate_snapshots      (indicative expected cost)
--   Planned     budget_categories.planned_amount (user allocation)
--   Commitment  bookings (confirmed/completed) agreed_amount
--   Expense     expenses.amount (actual incurred cost, not cancelled)
--   Payment     payments (money transferred; refunds are separate rows)
--   Balance     derived: obligation - net paid   (never stored)
-- =====================================================================

create type public.booking_status        as enum ('enquiry', 'quotation_sent', 'negotiation', 'confirmed', 'completed', 'cancelled');
create type public.instalment_kind       as enum ('deposit', 'instalment', 'final');
create type public.payment_direction     as enum ('payment', 'refund');
create type public.payment_record_status as enum ('completed', 'cancelled');
create type public.payee_type            as enum ('vendor', 'planner', 'other');
create type public.payment_method        as enum ('cash', 'bank_transfer', 'cheque', 'card', 'mobile_wallet', 'other');

-- ---------------------------------------------------------------------
-- Bookings (Phase 1: entered manually; Phase 3: created from quotations)
-- ---------------------------------------------------------------------
create table public.bookings (
  id                 uuid primary key default gen_random_uuid(),
  wedding_id         uuid not null references public.weddings (id) on delete cascade,
  event_id           uuid references public.events (id) on delete set null,
  category_id        uuid not null references public.budget_categories (id) on delete restrict,
  vendor_business_id uuid references public.vendor_businesses (id) on delete set null, -- Phase 3
  quotation_id       uuid,                                                              -- Phase 3
  vendor_name        text not null check (char_length(vendor_name) between 1 and 160),
  vendor_phone       text check (vendor_phone is null or vendor_phone ~ '^\+[1-9][0-9]{7,14}$'),
  title              text not null check (char_length(title) between 1 and 160),
  agreed_amount      public.money_paisa not null,
  currency           char(3) not null default 'PKR' check (currency = 'PKR'),
  status             public.booking_status not null default 'confirmed',
  service_date       date,
  confirmed_at       timestamptz,
  notes              text check (char_length(notes) <= 4000),
  created_by         uuid references auth.users (id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index bookings_wedding_idx on public.bookings (wedding_id, status);
create index bookings_category_idx on public.bookings (category_id);
create index bookings_event_idx on public.bookings (event_id);
create index bookings_vendor_idx on public.bookings (vendor_business_id);
create trigger bookings_updated_at before update on public.bookings
  for each row execute function private.set_updated_at();
create trigger bookings_created_by before insert or update on public.bookings
  for each row execute function private.set_created_by();
create trigger bookings_event_check before insert or update on public.bookings
  for each row execute function private.check_event_same_wedding();

create table public.booking_instalments (
  id         uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  wedding_id uuid not null references public.weddings (id) on delete cascade,
  kind       public.instalment_kind not null default 'instalment',
  label      text not null check (char_length(label) between 1 and 80),
  amount     public.money_paisa not null check (amount > 0),
  due_date   date,
  created_at timestamptz not null default now()
);
create index booking_instalments_booking_idx on public.booking_instalments (booking_id, due_date);
create index booking_instalments_due_idx on public.booking_instalments (wedding_id, due_date);

-- ---------------------------------------------------------------------
-- Expenses (actual incurred costs)
-- ---------------------------------------------------------------------
create table public.expenses (
  id                 uuid primary key default gen_random_uuid(),
  wedding_id         uuid not null references public.weddings (id) on delete cascade,
  event_id           uuid references public.events (id) on delete set null,
  category_id        uuid not null references public.budget_categories (id) on delete restrict,
  vendor_business_id uuid references public.vendor_businesses (id) on delete set null,
  vendor_name        text check (char_length(vendor_name) <= 160),
  title              text not null check (char_length(title) between 1 and 160),
  amount             public.money_paisa not null check (amount > 0),
  currency           char(3) not null default 'PKR' check (currency = 'PKR'),
  expense_date       date not null default current_date,
  due_date           date,
  preferred_method   public.payment_method,
  cancelled_at       timestamptz,
  notes              text check (char_length(notes) <= 4000),
  created_by         uuid references auth.users (id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index expenses_wedding_idx on public.expenses (wedding_id, expense_date desc);
create index expenses_category_idx on public.expenses (category_id);
create index expenses_event_idx on public.expenses (event_id);
create index expenses_due_idx on public.expenses (wedding_id, due_date) where cancelled_at is null;
create trigger expenses_updated_at before update on public.expenses
  for each row execute function private.set_updated_at();
create trigger expenses_created_by before insert or update on public.expenses
  for each row execute function private.set_created_by();
create trigger expenses_event_check before insert or update on public.expenses
  for each row execute function private.check_event_same_wedding();

-- ---------------------------------------------------------------------
-- Payments (money moved). Exactly one target: a booking or an expense.
-- ---------------------------------------------------------------------
create table public.payments (
  id           uuid primary key default gen_random_uuid(),
  wedding_id   uuid not null references public.weddings (id) on delete cascade,
  expense_id   uuid references public.expenses (id) on delete cascade,
  booking_id   uuid references public.bookings (id) on delete cascade,
  direction    public.payment_direction not null default 'payment',
  payer_user_id uuid references auth.users (id) on delete set null,
  payee_type   public.payee_type not null default 'vendor',
  payee_name   text check (char_length(payee_name) <= 160),
  amount       public.money_paisa not null check (amount > 0),
  currency     char(3) not null default 'PKR' check (currency = 'PKR'),
  payment_date date not null default current_date,
  method       public.payment_method not null default 'cash',
  reference    text check (char_length(reference) <= 120),
  status       public.payment_record_status not null default 'completed',
  notes        text check (char_length(notes) <= 2000),
  created_by   uuid references auth.users (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check (num_nonnulls(expense_id, booking_id) = 1)
);
create index payments_wedding_idx on public.payments (wedding_id, payment_date desc);
create index payments_expense_idx on public.payments (expense_id) where expense_id is not null;
create index payments_booking_idx on public.payments (booking_id) where booking_id is not null;
create trigger payments_updated_at before update on public.payments
  for each row execute function private.set_updated_at();
create trigger payments_created_by before insert or update on public.payments
  for each row execute function private.set_created_by();

-- Net paid on a target (completed payments minus completed refunds).
create or replace function private.net_paid_for(p_booking_id uuid, p_expense_id uuid, p_exclude uuid)
returns bigint language sql stable security definer set search_path = '' as $$
  select coalesce(sum(case when direction = 'payment' then amount else -amount end), 0)::bigint
  from public.payments
  where status = 'completed'
    and (id <> p_exclude or p_exclude is null)
    and ((p_booking_id is not null and booking_id = p_booking_id)
      or (p_expense_id is not null and expense_id = p_expense_id));
$$;

-- Validate payments: same wedding, no overpayment, refunds <= net paid,
-- immutable core fields (cancel instead of editing amounts).
create or replace function private.payments_validate()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_obligation bigint;
  v_net bigint;
  v_wedding uuid;
  v_status public.booking_status;
  v_cancelled timestamptz;
begin
  -- Check permission before reading any target data, so validation errors
  -- never leak another wedding's figures (BEFORE triggers run ahead of RLS checks).
  if (select auth.uid()) is not null and not private.can_edit_wedding(new.wedding_id) then
    raise exception 'new row violates row-level security policy' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' then
    if new.amount <> old.amount or new.direction <> old.direction
       or new.expense_id is distinct from old.expense_id or new.booking_id is distinct from old.booking_id
       or new.wedding_id <> old.wedding_id then
      raise exception 'Payment amount and target cannot be changed. Cancel this payment and record a new one.'
        using errcode = 'P0001';
    end if;
    if old.status = 'cancelled' and new.status = 'completed' then
      raise exception 'A cancelled payment cannot be restored. Record a new payment.' using errcode = 'P0001';
    end if;
    if new.status = 'cancelled' and old.status = 'completed' and new.direction = 'payment' then
      -- Cancelling a payment must not leave refunds larger than payments.
      v_net := private.net_paid_for(new.booking_id, new.expense_id, new.id);
      if v_net < 0 then
        raise exception 'Cancel the related refund first.' using errcode = 'P0001';
      end if;
    end if;
    return new;
  end if;

  -- INSERT
  if new.booking_id is not null then
    select wedding_id, agreed_amount, status into v_wedding, v_obligation, v_status
    from public.bookings where id = new.booking_id for update;
    if not found then raise exception 'Booking not found.' using errcode = 'P0002'; end if;
    if new.direction = 'payment' and v_status not in ('confirmed', 'completed') then
      raise exception 'Payments can only be recorded against confirmed or completed bookings.' using errcode = 'P0001';
    end if;
  else
    select wedding_id, amount, cancelled_at into v_wedding, v_obligation, v_cancelled
    from public.expenses where id = new.expense_id for update;
    if not found then raise exception 'Expense not found.' using errcode = 'P0002'; end if;
    if new.direction = 'payment' and v_cancelled is not null then
      raise exception 'Payments cannot be recorded against a cancelled expense.' using errcode = 'P0001';
    end if;
  end if;

  if v_wedding <> new.wedding_id then
    raise exception 'Payment target does not belong to this wedding.' using errcode = 'P0001';
  end if;

  if new.status = 'completed' then
    v_net := private.net_paid_for(new.booking_id, new.expense_id, null);
    if new.direction = 'payment' and v_net + new.amount > v_obligation then
      raise exception 'Payment exceeds the remaining balance (PKR %).',
        to_char((v_obligation - v_net) / 100.0, 'FM999,999,999,990') using errcode = 'P0001';
    end if;
    if new.direction = 'refund' and new.amount > v_net then
      raise exception 'Refund exceeds the amount paid (PKR %).',
        to_char(v_net / 100.0, 'FM999,999,999,990') using errcode = 'P0001';
    end if;
  end if;

  new.payer_user_id := coalesce(new.payer_user_id, (select auth.uid()));
  return new;
end $$;
create trigger payments_validate before insert or update on public.payments
  for each row execute function private.payments_validate();

-- Obligations cannot drop below what is already paid.
create or replace function private.obligation_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_net bigint;
  v_sched bigint;
begin
  if tg_table_name = 'bookings' then
    if new.wedding_id <> old.wedding_id then
      raise exception 'Bookings cannot move between weddings.' using errcode = 'P0001';
    end if;
    v_net := private.net_paid_for(new.id, null, null);
    if new.agreed_amount < v_net then
      raise exception 'Agreed amount cannot be less than the amount already paid.' using errcode = 'P0001';
    end if;
    select coalesce(sum(amount), 0) into v_sched from public.booking_instalments where booking_id = new.id;
    if new.agreed_amount < v_sched then
      raise exception 'Agreed amount cannot be less than the scheduled instalments.' using errcode = 'P0001';
    end if;
    if new.status in ('confirmed', 'completed') and new.confirmed_at is null then
      new.confirmed_at := now();
    end if;
  else
    if new.wedding_id <> old.wedding_id then
      raise exception 'Expenses cannot move between weddings.' using errcode = 'P0001';
    end if;
    v_net := private.net_paid_for(null, new.id, null);
    if new.amount < v_net then
      raise exception 'Expense amount cannot be less than the amount already paid.' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;
create trigger bookings_obligation_guard before update on public.bookings
  for each row execute function private.obligation_guard();
create trigger expenses_obligation_guard before update on public.expenses
  for each row execute function private.obligation_guard();

create or replace function private.bookings_set_confirmed()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status in ('confirmed', 'completed') and new.confirmed_at is null then
    new.confirmed_at := now();
  end if;
  return new;
end $$;
create trigger bookings_set_confirmed before insert on public.bookings
  for each row execute function private.bookings_set_confirmed();

-- Delete only when no completed payments exist (keep financial history).
create or replace function private.block_delete_with_payments()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (
    select 1 from public.payments p
    where p.status = 'completed'
      and ((tg_table_name = 'expenses' and p.expense_id = old.id)
        or (tg_table_name = 'bookings' and p.booking_id = old.id))
  ) then
    raise exception 'This record has recorded payments. Cancel the payments first, or mark it as cancelled.'
      using errcode = 'P0001';
  end if;
  return old;
end $$;
create trigger expenses_block_delete before delete on public.expenses
  for each row execute function private.block_delete_with_payments();
create trigger bookings_block_delete before delete on public.bookings
  for each row execute function private.block_delete_with_payments();

-- Instalments: same wedding as booking; total <= agreed amount.
create or replace function private.instalments_validate()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_agreed bigint;
  v_wedding uuid;
  v_sum bigint;
begin
  -- Check permission before reading any target data, so validation errors
  -- never leak another wedding's figures (BEFORE triggers run ahead of RLS checks).
  if (select auth.uid()) is not null and not private.can_edit_wedding(new.wedding_id) then
    raise exception 'new row violates row-level security policy' using errcode = '42501';
  end if;
  select agreed_amount, wedding_id into v_agreed, v_wedding
  from public.bookings where id = new.booking_id for update;
  if not found then raise exception 'Booking not found.' using errcode = 'P0002'; end if;
  new.wedding_id := v_wedding;
  select coalesce(sum(amount), 0) into v_sum from public.booking_instalments
  where booking_id = new.booking_id and id <> new.id;
  if v_sum + new.amount > v_agreed then
    raise exception 'Scheduled instalments cannot exceed the agreed amount.' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger booking_instalments_validate before insert or update on public.booking_instalments
  for each row execute function private.instalments_validate();

-- Category must belong to the same wedding.
create or replace function private.check_category_same_wedding()
returns trigger language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from public.budget_categories c where c.id = new.category_id and c.wedding_id = new.wedding_id) then
    raise exception 'Category does not belong to this wedding.' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger bookings_category_check before insert or update on public.bookings
  for each row execute function private.check_category_same_wedding();
create trigger expenses_category_check before insert or update on public.expenses
  for each row execute function private.check_category_same_wedding();

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.bookings            enable row level security;
alter table public.booking_instalments enable row level security;
alter table public.expenses            enable row level security;
alter table public.payments            enable row level security;

create policy bookings_select on public.bookings for select to authenticated
  using (private.can_view_wedding(wedding_id));
create policy bookings_write on public.bookings for all to authenticated
  using (private.can_edit_wedding(wedding_id)) with check (private.can_edit_wedding(wedding_id));

create policy instalments_select on public.booking_instalments for select to authenticated
  using (private.can_view_wedding(wedding_id));
create policy instalments_write on public.booking_instalments for all to authenticated
  using (private.can_edit_wedding(wedding_id)) with check (private.can_edit_wedding(wedding_id));

create policy expenses_select on public.expenses for select to authenticated
  using (private.can_view_wedding(wedding_id));
create policy expenses_write on public.expenses for all to authenticated
  using (private.can_edit_wedding(wedding_id)) with check (private.can_edit_wedding(wedding_id));

create policy payments_select on public.payments for select to authenticated
  using (private.can_view_wedding(wedding_id));
create policy payments_insert on public.payments for insert to authenticated
  with check (private.can_edit_wedding(wedding_id));
create policy payments_update on public.payments for update to authenticated
  using (private.can_edit_wedding(wedding_id)) with check (private.can_edit_wedding(wedding_id));
-- No delete policy on payments: cancel instead (audit trail).

revoke all on public.bookings, public.booking_instalments, public.expenses, public.payments from anon;
grant select, insert, update, delete on public.bookings, public.booking_instalments, public.expenses to authenticated;
grant select, insert, update on public.payments to authenticated;

-- ---------------------------------------------------------------------
-- Balance views (security_invoker => caller's RLS applies)
-- ---------------------------------------------------------------------
create or replace function private.effective_today()
returns date language sql stable set search_path = '' as $$
  select (now() at time zone 'Asia/Karachi')::date;
$$;
grant execute on function private.effective_today() to authenticated;

create view public.expense_balances with (security_invoker = true) as
with sums as (
  select e.id,
         coalesce(sum(p.amount) filter (where p.direction = 'payment' and p.status = 'completed'), 0)::bigint as paid_gross,
         coalesce(sum(p.amount) filter (where p.direction = 'refund'  and p.status = 'completed'), 0)::bigint as refunded
  from public.expenses e
  left join public.payments p on p.expense_id = e.id
  group by e.id
)
select e.id as expense_id, e.wedding_id, e.category_id, e.event_id, e.title, e.amount, e.due_date,
       e.cancelled_at,
       s.paid_gross, s.refunded,
       (s.paid_gross - s.refunded)::bigint as net_paid,
       case when e.cancelled_at is not null then 0
            else greatest(e.amount - (s.paid_gross - s.refunded), 0) end::bigint as balance,
       case
         when e.cancelled_at is not null and s.refunded > 0 and s.paid_gross - s.refunded = 0 then 'refunded'
         when e.cancelled_at is not null then 'cancelled'
         when s.paid_gross - s.refunded >= e.amount then 'paid'
         when s.refunded > 0 and s.paid_gross - s.refunded = 0 then 'refunded'
         when e.due_date is not null and e.due_date < private.effective_today() then 'overdue'
         when s.paid_gross - s.refunded > 0 then 'partially_paid'
         else 'unpaid'
       end as payment_status
from public.expenses e
join sums s on s.id = e.id;

create view public.booking_balances with (security_invoker = true) as
with sums as (
  select b.id,
         coalesce(sum(p.amount) filter (where p.direction = 'payment' and p.status = 'completed'), 0)::bigint as paid_gross,
         coalesce(sum(p.amount) filter (where p.direction = 'refund'  and p.status = 'completed'), 0)::bigint as refunded
  from public.bookings b
  left join public.payments p on p.booking_id = b.id
  group by b.id
),
next_due as (
  select i.booking_id, min(i.due_date) as first_due
  from public.booking_instalments i group by i.booking_id
)
select b.id as booking_id, b.wedding_id, b.category_id, b.event_id, b.title, b.vendor_name, b.status,
       b.agreed_amount,
       (b.status in ('confirmed', 'completed')) as is_committed,
       s.paid_gross, s.refunded,
       (s.paid_gross - s.refunded)::bigint as net_paid,
       case when b.status in ('confirmed', 'completed')
            then greatest(b.agreed_amount - (s.paid_gross - s.refunded), 0) else 0 end::bigint as balance,
       nd.first_due
from public.bookings b
join sums s on s.id = b.id
left join next_due nd on nd.booking_id = b.id;

-- Instalment status: net paid on a booking is allocated to instalments in due-date order.
create view public.booking_instalment_status with (security_invoker = true) as
with ordered as (
  select i.*, bb.net_paid, bb.status as booking_status, bb.vendor_name, bb.title as booking_title,
         sum(i.amount) over (partition by i.booking_id order by i.due_date nulls last, i.created_at, i.id) as cum_amount
  from public.booking_instalments i
  join public.booking_balances bb on bb.booking_id = i.booking_id
)
select id as instalment_id, booking_id, wedding_id, kind, label, amount, due_date, vendor_name, booking_title, booking_status,
       least(amount, greatest(0, net_paid - (cum_amount - amount)))::bigint as allocated_paid,
       (amount - least(amount, greatest(0, net_paid - (cum_amount - amount))))::bigint as remaining,
       case
         when booking_status = 'cancelled' then 'cancelled'
         when amount - least(amount, greatest(0, net_paid - (cum_amount - amount))) = 0 then 'paid'
         when due_date is not null and due_date < private.effective_today() then 'overdue'
         when least(amount, greatest(0, net_paid - (cum_amount - amount))) > 0 then 'partially_paid'
         else 'unpaid'
       end as payment_status
from ordered;

grant select on public.expense_balances, public.booking_balances, public.booking_instalment_status to authenticated;

-- ---------------------------------------------------------------------
-- Dashboard/report functions (security invoker => RLS applies)
-- ---------------------------------------------------------------------
create or replace function private.setting_int(p_key text, p_default integer)
returns integer language sql stable set search_path = '' as $$
  select coalesce((select (value #>> '{}')::integer from public.platform_settings where key = p_key), p_default);
$$;
grant execute on function private.setting_int(text, integer) to anon, authenticated;

create or replace function public.wedding_category_summary(p_wedding_id uuid)
returns table (
  category_id uuid, name text, category_type public.category_type, service_category_key text,
  sort_order integer, is_priority boolean,
  planned bigint, estimated bigint, committed bigint, actual bigint, paid bigint,
  outstanding bigint, projected bigint, has_dependants boolean
)
language sql stable security invoker set search_path = '' as $$
  with b as (
    select category_id,
           sum(agreed_amount) filter (where is_committed) as committed,
           sum(net_paid) as paid,
           sum(balance) as outstanding,
           count(*) as n
    from public.booking_balances where wedding_id = p_wedding_id group by category_id
  ),
  e as (
    select category_id,
           sum(amount) filter (where cancelled_at is null) as actual,
           sum(net_paid) as paid,
           sum(balance) as outstanding,
           count(*) as n
    from public.expense_balances where wedding_id = p_wedding_id group by category_id
  )
  select c.id, c.name, c.category_type, sc.key, c.sort_order, c.is_priority,
         c.planned_amount::bigint,
         c.estimated_amount::bigint,
         coalesce(b.committed, 0)::bigint,
         coalesce(e.actual, 0)::bigint,
         (coalesce(b.paid, 0) + coalesce(e.paid, 0))::bigint,
         (coalesce(b.outstanding, 0) + coalesce(e.outstanding, 0))::bigint,
         greatest(c.planned_amount, coalesce(b.committed, 0) + coalesce(e.actual, 0))::bigint,
         (coalesce(b.n, 0) + coalesce(e.n, 0)) > 0
  from public.budget_categories c
  left join public.service_categories sc on sc.id = c.service_category_id
  left join b on b.category_id = c.id
  left join e on e.category_id = c.id
  where c.wedding_id = p_wedding_id
  order by c.sort_order, c.name;
$$;

create or replace function public.wedding_financial_summary(p_wedding_id uuid)
returns table (
  total_budget bigint, estimated_total bigint, planned_total bigint, committed_total bigint,
  actual_expense_total bigint, paid_total bigint, outstanding_total bigint,
  projected_total bigint, remaining_budget bigint, unallocated bigint,
  near_threshold_pct integer, health text
)
language sql stable security invoker set search_path = '' as $$
  with w as (
    select id, total_budget::bigint as budget,
           coalesce(near_threshold_pct::integer, private.setting_int('budget_near_threshold_pct', 90)) as threshold
    from public.weddings where id = p_wedding_id
  ),
  c as (
    select coalesce(sum(planned), 0)::bigint as planned,
           coalesce(sum(committed), 0)::bigint as committed,
           coalesce(sum(actual), 0)::bigint as actual,
           coalesce(sum(paid), 0)::bigint as paid,
           coalesce(sum(outstanding), 0)::bigint as outstanding,
           coalesce(sum(projected), 0)::bigint as projected
    from public.wedding_category_summary(p_wedding_id)
  ),
  s as (
    select estimated_total::bigint as est from public.budget_estimate_snapshots
    where wedding_id = p_wedding_id order by version desc limit 1
  ),
  -- Paid also includes refunds/payments on cancelled bookings (net), so compute from payments directly.
  pay as (
    select coalesce(sum(case when direction = 'payment' then amount else -amount end), 0)::bigint as net
    from public.payments where wedding_id = p_wedding_id and status = 'completed'
  )
  select w.budget, (select est from s), c.planned, c.committed, c.actual, pay.net, c.outstanding,
         c.projected, (w.budget - c.projected), (w.budget - c.planned), w.threshold,
         case
           when c.projected > w.budget then 'over_budget'
           when w.budget > 0 and c.projected * 100 >= w.budget * w.threshold then 'near_limit'
           else 'on_track'
         end
  from w cross join c cross join pay;
$$;

create or replace function public.wedding_event_summary(p_wedding_id uuid)
returns table (event_id uuid, title text, event_type public.event_type, starts_at timestamptz,
               status public.event_status, guest_count integer, event_budget bigint,
               committed bigint, actual bigint, paid bigint, sort_order integer)
language sql stable security invoker set search_path = '' as $$
  with b as (
    select event_id, sum(agreed_amount) filter (where is_committed) as committed, sum(net_paid) as paid
    from public.booking_balances where wedding_id = p_wedding_id group by event_id
  ),
  e as (
    select event_id, sum(amount) filter (where cancelled_at is null) as actual, sum(net_paid) as paid
    from public.expense_balances where wedding_id = p_wedding_id group by event_id
  )
  select ev.id, ev.title, ev.event_type, ev.starts_at, ev.status,
         coalesce(ev.guest_count, w.guest_count), ev.event_budget::bigint,
         coalesce(b.committed, 0)::bigint, coalesce(e.actual, 0)::bigint,
         (coalesce(b.paid, 0) + coalesce(e.paid, 0))::bigint, ev.sort_order
  from public.events ev
  join public.weddings w on w.id = ev.wedding_id
  left join b on b.event_id = ev.id
  left join e on e.event_id = ev.id
  where ev.wedding_id = p_wedding_id
  union all
  select null, 'Not linked to an event', null, null, null, null, null,
         coalesce((select committed from b where event_id is null), 0)::bigint,
         coalesce((select actual from e where event_id is null), 0)::bigint,
         (coalesce((select paid from b where event_id is null), 0) + coalesce((select paid from e where event_id is null), 0))::bigint,
         2147483647
  where exists (select 1 from b where event_id is null) or exists (select 1 from e where event_id is null)
  order by 11, 4 nulls last;
$$;

-- Upcoming / overdue amounts due (expenses with due dates + booking instalments).
create or replace function public.wedding_payments_due(p_wedding_id uuid, p_days integer default 60)
returns table (source text, source_id uuid, booking_id uuid, expense_id uuid, title text, vendor_name text,
               due_date date, remaining bigint, payment_status text)
language sql stable security invoker set search_path = '' as $$
  select 'instalment', i.instalment_id, i.booking_id, null::uuid, i.booking_title || ' — ' || i.label, i.vendor_name,
         i.due_date, i.remaining, i.payment_status
  from public.booking_instalment_status i
  where i.wedding_id = p_wedding_id and i.remaining > 0 and i.booking_status in ('confirmed', 'completed')
    and i.due_date is not null and i.due_date <= private.effective_today() + p_days
  union all
  select 'expense', x.expense_id, null, x.expense_id, x.title, e.vendor_name, x.due_date, x.balance, x.payment_status
  from public.expense_balances x
  join public.expenses e on e.id = x.expense_id
  where x.wedding_id = p_wedding_id and x.balance > 0 and x.cancelled_at is null
    and x.due_date is not null and x.due_date <= private.effective_today() + p_days
  order by 7, 5;
$$;

revoke execute on function public.wedding_category_summary(uuid), public.wedding_financial_summary(uuid),
  public.wedding_event_summary(uuid), public.wedding_payments_due(uuid, integer) from public, anon;
grant execute on function public.wedding_category_summary(uuid), public.wedding_financial_summary(uuid),
  public.wedding_event_summary(uuid), public.wedding_payments_due(uuid, integer) to authenticated;


-- #####################################################################
-- 20261223000004_files_activity_notifications.sql
-- #####################################################################

-- =====================================================================
-- Migration 4: file attachments (private storage), activity/audit log,
-- in-app notifications.
-- =====================================================================

-- ---------------------------------------------------------------------
-- File attachments
-- ---------------------------------------------------------------------
create table public.file_attachments (
  id            uuid primary key default gen_random_uuid(),
  wedding_id    uuid not null references public.weddings (id) on delete cascade,
  owner_user_id uuid references auth.users (id) on delete set null,
  storage_path  text not null unique,
  file_name     text not null check (char_length(file_name) between 1 and 200),
  mime_type     text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  size_bytes    integer not null check (size_bytes between 1 and 10485760),
  related_type  text not null check (related_type in ('expense', 'booking', 'payment', 'event')),
  related_id    uuid not null,
  created_at    timestamptz not null default now()
);
create index file_attachments_related_idx on public.file_attachments (related_type, related_id);
create index file_attachments_wedding_idx on public.file_attachments (wedding_id);

create or replace function private.file_attachments_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.owner_user_id := (select auth.uid());
  -- Path must live under the wedding's folder.
  if split_part(new.storage_path, '/', 1) <> new.wedding_id::text then
    raise exception 'Invalid storage path.' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger file_attachments_guard before insert on public.file_attachments
  for each row execute function private.file_attachments_guard();

alter table public.file_attachments enable row level security;
create policy files_select on public.file_attachments for select to authenticated
  using (private.can_view_wedding(wedding_id));
create policy files_insert on public.file_attachments for insert to authenticated
  with check (private.can_edit_wedding(wedding_id));
create policy files_delete on public.file_attachments for delete to authenticated
  using (private.can_edit_wedding(wedding_id));
revoke all on public.file_attachments from anon;
grant select, insert, delete on public.file_attachments to authenticated;

-- Private bucket: path = {wedding_id}/{related_type}/{uuid}-{file_name}
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('wedding-files', 'wedding-files', false, 10485760,
        array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;

create or replace function private.storage_wedding_id(p_name text)
returns uuid language plpgsql immutable set search_path = '' as $$
begin
  return split_part(p_name, '/', 1)::uuid;
exception when others then
  return null;
end $$;
grant execute on function private.storage_wedding_id(text) to authenticated;

create policy wedding_files_read on storage.objects for select to authenticated
  using (bucket_id = 'wedding-files' and private.can_view_wedding(private.storage_wedding_id(name)));
create policy wedding_files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'wedding-files' and private.can_edit_wedding(private.storage_wedding_id(name)));
create policy wedding_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'wedding-files' and private.can_edit_wedding(private.storage_wedding_id(name)));

-- ---------------------------------------------------------------------
-- Activity / audit log (written only by triggers)
-- ---------------------------------------------------------------------
create table public.activity_logs (
  id            uuid primary key default gen_random_uuid(),
  actor_user_id uuid,
  wedding_id    uuid,            -- intentionally no FK: audit rows outlive deleted records
  action        text not null,   -- insert | update | delete
  entity_type   text not null,
  entity_id     uuid,
  summary       text,
  metadata_json jsonb not null default '{}'::jsonb,
  created_at    timestamptz not null default now()
);
create index activity_logs_wedding_idx on public.activity_logs (wedding_id, created_at desc);
create index activity_logs_actor_idx on public.activity_logs (actor_user_id, created_at desc);
create index activity_logs_entity_idx on public.activity_logs (entity_type, entity_id);

alter table public.activity_logs enable row level security;
create policy activity_select on public.activity_logs for select to authenticated
  using ((wedding_id is not null and private.can_view_wedding(wedding_id))
         or (wedding_id is null and private.is_admin()));
revoke all on public.activity_logs from anon;
grant select on public.activity_logs to authenticated;

create or replace function private.log_activity()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_new jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  v_old jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  v_row jsonb := coalesce(v_new, v_old);
  v_changes jsonb := '{}'::jsonb;
  v_key text;
  v_wedding uuid;
  v_summary text;
begin
  if tg_table_name = 'weddings' then
    v_wedding := (v_row ->> 'id')::uuid;
  elsif tg_table_name = 'user_roles' then
    v_wedding := null;
  else
    v_wedding := (v_row ->> 'wedding_id')::uuid;
  end if;

  if tg_op = 'UPDATE' then
    for v_key in select jsonb_object_keys(v_new) loop
      if v_key not in ('updated_at', 'created_at') and (v_new -> v_key) is distinct from (v_old -> v_key) then
        v_changes := v_changes || jsonb_build_object(v_key, jsonb_build_object('from', v_old -> v_key, 'to', v_new -> v_key));
      end if;
    end loop;
    if v_changes = '{}'::jsonb then
      return null; -- nothing meaningful changed
    end if;
  end if;

  v_summary := coalesce(v_row ->> 'title', v_row ->> 'name', v_row ->> 'label', v_row ->> 'role');

  insert into public.activity_logs (actor_user_id, wedding_id, action, entity_type, entity_id, summary, metadata_json)
  values (
    (select auth.uid()), v_wedding, lower(tg_op), tg_table_name, (v_row ->> 'id')::uuid, v_summary,
    case tg_op
      when 'UPDATE' then jsonb_build_object('changes', v_changes)
      when 'INSERT' then jsonb_build_object('amount', coalesce(v_row -> 'amount', v_row -> 'agreed_amount', v_row -> 'planned_amount'),
                                            'user_id', v_row -> 'user_id', 'direction', v_row -> 'direction')
      else jsonb_build_object('amount', coalesce(v_row -> 'amount', v_row -> 'agreed_amount'))
    end
  );
  return null;
end $$;

create trigger audit_weddings after insert or update or delete on public.weddings
  for each row execute function private.log_activity();
create trigger audit_events after insert or update or delete on public.events
  for each row execute function private.log_activity();
create trigger audit_budget_categories after insert or update or delete on public.budget_categories
  for each row execute function private.log_activity();
create trigger audit_bookings after insert or update or delete on public.bookings
  for each row execute function private.log_activity();
create trigger audit_booking_instalments after insert or update or delete on public.booking_instalments
  for each row execute function private.log_activity();
create trigger audit_expenses after insert or update or delete on public.expenses
  for each row execute function private.log_activity();
create trigger audit_payments after insert or update or delete on public.payments
  for each row execute function private.log_activity();
create trigger audit_wedding_members after insert or update or delete on public.wedding_members
  for each row execute function private.log_activity();
create trigger audit_user_roles after insert or update or delete on public.user_roles
  for each row execute function private.log_activity();
create trigger audit_snapshots after insert on public.budget_estimate_snapshots
  for each row execute function private.log_activity();

-- ---------------------------------------------------------------------
-- Notifications (in-app)
-- ---------------------------------------------------------------------
create table public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  wedding_id uuid references public.weddings (id) on delete cascade,
  type       text not null check (type in ('task_due', 'payment_due', 'invitation', 'system')),
  title      text not null check (char_length(title) <= 200),
  body       text check (char_length(body) <= 1000),
  link       text check (link is null or link ~ '^/[A-Za-z0-9/_\-?=&%.]*$'),  -- internal links only
  dedupe_key text,
  read_at    timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, dedupe_key)
);
create index notifications_user_idx on public.notifications (user_id, read_at, created_at desc);

alter table public.notifications enable row level security;
create policy notifications_select on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
create policy notifications_update on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy notifications_delete on public.notifications for delete to authenticated
  using (user_id = (select auth.uid()));
revoke all on public.notifications from anon;
grant select, update, delete on public.notifications to authenticated;

-- Only read_at may change.
create or replace function private.notifications_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.user_id := old.user_id; new.type := old.type; new.title := old.title; new.body := old.body;
  new.link := old.link; new.dedupe_key := old.dedupe_key; new.wedding_id := old.wedding_id;
  new.created_at := old.created_at;
  return new;
end $$;
create trigger notifications_guard before update on public.notifications
  for each row execute function private.notifications_guard();

-- Generate due-date reminders for the calling user (idempotent via dedupe_key).
-- Called when the signed-in user opens the app. A pg_cron job can call
-- private.generate_reminders_for(user) for everyone in a later phase.
create or replace function private.generate_reminders_for(p_user_id uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_task_days integer := private.setting_int('reminder_days_tasks', 3);
  v_pay_days integer := private.setting_int('reminder_days_payments', 7);
  v_today date := private.effective_today();
  v_prefs jsonb;
  v_count integer := 0;
  v_n integer;
begin
  select notification_prefs into v_prefs from public.profiles where id = p_user_id;

  if coalesce((v_prefs ->> 'task_reminders')::boolean, true) then
    insert into public.notifications (user_id, wedding_id, type, title, body, link, dedupe_key)
    select p_user_id, t.wedding_id, 'task_due',
           case when t.due_date < v_today then 'Task overdue: ' else 'Task due soon: ' end || t.title,
           'Due ' || to_char(t.due_date, 'DD Mon YYYY'),
           '/w/' || t.wedding_id || '/checklist',
           'task:' || t.id || ':' || t.due_date
    from public.wedding_tasks t
    join public.wedding_members m on m.wedding_id = t.wedding_id and m.user_id = p_user_id
    where t.status <> 'done' and t.due_date is not null and t.due_date <= v_today + v_task_days
      and (t.assigned_to = p_user_id or (t.assigned_to is null and m.member_role = 'owner'))
    on conflict (user_id, dedupe_key) do nothing;
    get diagnostics v_n = row_count; v_count := v_count + v_n;
  end if;

  if coalesce((v_prefs ->> 'payment_reminders')::boolean, true) then
    insert into public.notifications (user_id, wedding_id, type, title, body, link, dedupe_key)
    select p_user_id, d.wedding_id, 'payment_due',
           case when d.due_date < v_today then 'Payment overdue: ' else 'Payment due soon: ' end || d.title,
           'PKR ' || to_char(d.remaining / 100.0, 'FM999,999,999,990') || ' due ' || to_char(d.due_date, 'DD Mon YYYY'),
           '/w/' || d.wedding_id || '/payments',
           'pay:' || d.id || ':' || d.due_date
    from (
      select i.instalment_id as id, i.wedding_id, i.booking_title || ' — ' || i.label as title, i.due_date, i.remaining
      from public.booking_instalment_status i
      where i.remaining > 0 and i.booking_status in ('confirmed', 'completed') and i.due_date is not null
      union all
      select x.expense_id, x.wedding_id, x.title, x.due_date, x.balance
      from public.expense_balances x
      where x.balance > 0 and x.cancelled_at is null and x.due_date is not null
    ) d
    join public.wedding_members m on m.wedding_id = d.wedding_id and m.user_id = p_user_id
                                  and m.member_role in ('owner', 'editor')
    where d.due_date <= v_today + v_pay_days
    on conflict (user_id, dedupe_key) do nothing;
    get diagnostics v_n = row_count; v_count := v_count + v_n;
  end if;

  return v_count;
end $$;

create or replace function public.refresh_my_notifications()
returns integer language sql security definer set search_path = '' as $$
  select case when (select auth.uid()) is null then 0
              else private.generate_reminders_for((select auth.uid())) end;
$$;
revoke execute on function public.refresh_my_notifications() from public, anon;
grant execute on function public.refresh_my_notifications() to authenticated;
revoke execute on function private.generate_reminders_for(uuid) from public, anon, authenticated;


-- #####################################################################
-- 20261223000005_admin.sql
-- #####################################################################

-- =====================================================================
-- Migration 5: admin-only operations. Every function checks is_admin()
-- server-side; nothing here trusts the browser.
-- =====================================================================

create or replace function private.require_admin()
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;
end $$;

-- Create a new price version (or the first one). Old version is deactivated,
-- never edited, so wedding snapshots keep their original figures.
create or replace function public.admin_save_price_estimate(
  p_previous_id uuid,
  p_category_id uuid,
  p_city_id uuid,
  p_package_tier public.package_tier,
  p_unit public.price_unit,
  p_low bigint,
  p_typical bigint,
  p_high bigint,
  p_effective_from date,
  p_source_note text,
  p_is_verified boolean
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  perform private.require_admin();

  if p_previous_id is not null then
    update public.price_estimates
       set is_active = false, superseded_at = now()
     where id = p_previous_id and is_active;
  end if;

  -- Deactivate any other active row for the same key.
  update public.price_estimates
     set is_active = false, superseded_at = now()
   where category_id = p_category_id and city_id = p_city_id and package_tier = p_package_tier and is_active;

  insert into public.price_estimates (category_id, city_id, package_tier, unit, low_amount, typical_amount, high_amount,
                                      effective_from, last_reviewed_at, is_verified, source_note, previous_id)
  values (p_category_id, p_city_id, p_package_tier, p_unit, p_low, p_typical, p_high,
          coalesce(p_effective_from, current_date), now(), coalesce(p_is_verified, false),
          nullif(trim(p_source_note), ''), p_previous_id)
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.admin_mark_price_reviewed(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  update public.price_estimates set last_reviewed_at = now() where id = p_id;
end $$;

create or replace function public.admin_deactivate_price(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  update public.price_estimates set is_active = false, superseded_at = now() where id = p_id;
end $$;

-- Grant or revoke a role. Admins cannot remove their own admin role.
create or replace function public.admin_set_user_role(p_user_id uuid, p_role public.app_role, p_grant boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if p_user_id = (select auth.uid()) and p_role = 'admin' and not p_grant then
    raise exception 'You cannot remove your own admin role.' using errcode = 'P0001';
  end if;
  if p_grant then
    insert into public.user_roles (user_id, role, granted_by) values (p_user_id, p_role, (select auth.uid()))
    on conflict (user_id, role) do nothing;
  else
    if p_role = 'customer' then
      raise exception 'The customer role cannot be removed.' using errcode = 'P0001';
    end if;
    delete from public.user_roles where user_id = p_user_id and role = p_role;
  end if;
end $$;

create or replace function public.admin_list_users(p_search text default null, p_limit integer default 25, p_offset integer default 0)
returns table (id uuid, email text, full_name text, account_type public.account_type, roles public.app_role[],
               created_at timestamptz, last_sign_in_at timestamptz, total_count bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return query
  select u.id, u.email::text, p.full_name, p.account_type,
         coalesce(array_agg(r.role order by r.role) filter (where r.role is not null), '{}'),
         u.created_at, u.last_sign_in_at,
         count(*) over ()
  from auth.users u
  left join public.profiles p on p.id = u.id
  left join public.user_roles r on r.user_id = u.id
  where p_search is null or p_search = ''
     or u.email ilike '%' || p_search || '%' or p.full_name ilike '%' || p_search || '%'
  group by u.id, u.email, p.full_name, p.account_type, u.created_at, u.last_sign_in_at
  order by u.created_at desc
  limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0);
end $$;

-- Aggregate platform metrics only; admins do not read private wedding finances.
create or replace function public.admin_platform_stats()
returns table (total_users bigint, active_weddings bigint, pending_planners bigint, approved_planners bigint,
               pending_vendors bigint, verified_vendors bigint, active_price_records bigint,
               prices_needing_review bigint, unverified_price_records bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return query select
    (select count(*) from auth.users),
    (select count(*) from public.weddings where status = 'planning'),
    (select count(*) from public.planner_businesses where status = 'pending'),
    (select count(*) from public.planner_businesses where status = 'approved'),
    (select count(*) from public.vendor_businesses where verification_status = 'pending'),
    (select count(*) from public.vendor_businesses where verification_status = 'approved'),
    (select count(*) from public.price_estimates where is_active),
    (select count(*) from public.price_estimates where is_active
       and (last_reviewed_at is null or last_reviewed_at < now() - interval '180 days')),
    (select count(*) from public.price_estimates where is_active and not is_verified);
end $$;

create or replace function public.admin_set_business_status(p_kind text, p_id uuid, p_status public.business_status)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if p_kind = 'planner' then
    update public.planner_businesses set status = p_status where id = p_id;
  elsif p_kind = 'vendor' then
    update public.vendor_businesses set verification_status = p_status where id = p_id;
  else
    raise exception 'Unknown business type.' using errcode = '22023';
  end if;
end $$;

do $$
declare f text;
begin
  foreach f in array array[
    'public.admin_save_price_estimate(uuid, uuid, uuid, public.package_tier, public.price_unit, bigint, bigint, bigint, date, text, boolean)',
    'public.admin_mark_price_reviewed(uuid)',
    'public.admin_deactivate_price(uuid)',
    'public.admin_set_user_role(uuid, public.app_role, boolean)',
    'public.admin_list_users(text, integer, integer)',
    'public.admin_platform_stats()',
    'public.admin_set_business_status(text, uuid, public.business_status)'
  ] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- Bootstrap: promote a user to admin from the SQL editor / CLI only
-- (service role or postgres). Not callable by API clients.
create or replace function private.bootstrap_admin(p_email text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  select id into v_id from auth.users where lower(email) = lower(p_email);
  if v_id is null then
    raise exception 'No user with email %', p_email;
  end if;
  insert into public.user_roles (user_id, role) values (v_id, 'admin') on conflict do nothing;
end $$;
revoke execute on function private.bootstrap_admin(text) from public, anon, authenticated;


-- #####################################################################
-- seed.sql (SAMPLE price data)
-- #####################################################################

-- =====================================================================
-- SAMPLE PRICE DATA — LOCAL / DEMO ONLY
-- These figures are placeholders for development. They are NOT verified
-- market prices and must be reviewed by the platform team before any
-- production use. Every row is flagged is_verified = false and carries a
-- "SAMPLE" source note so the UI can label it clearly.
-- See docs/PRICING_DATA.md for the review and update process.
-- =====================================================================

with base (category_key, unit, simple_pkr, standard_pkr, premium_pkr, luxury_pkr) as (
  values
    ('venue',           'per_event'::public.price_unit,  150000,  300000,  600000, 1200000),
    ('catering',        'per_guest'::public.price_unit,    1200,    2000,    3200,    5000),
    ('decor',           'per_event'::public.price_unit,   60000,  150000,  350000,  800000),
    ('photography',     'per_event'::public.price_unit,   50000,  100000,  200000,  400000),
    ('bridal_clothing', 'package'::public.price_unit,    150000,  350000,  800000, 2000000),
    ('groom_clothing',  'package'::public.price_unit,     50000,  120000,  250000,  600000),
    ('makeup',          'per_event'::public.price_unit,   20000,   50000,  100000,  200000),
    ('jewellery',       'package'::public.price_unit,    200000,  500000, 1200000, 3000000),
    ('invitations',     'per_guest'::public.price_unit,      80,     150,     300,     600),
    ('transport',       'per_event'::public.price_unit,   15000,   35000,   80000,  200000),
    ('gifts',           'package'::public.price_unit,     50000,  150000,  300000,  700000),
    ('music',           'per_event'::public.price_unit,   25000,   60000,  150000,  350000),
    ('planner_fee',     'package'::public.price_unit,     50000,  150000,  400000, 1000000)
),
city_factor (slug, pct) as (
  values ('lahore', 100), ('karachi', 105), ('islamabad', 110), ('rawalpindi', 95),
         ('faisalabad', 85), ('multan', 80), ('gujranwala', 80), ('sialkot', 85),
         ('peshawar', 85), ('quetta', 80), ('other', 85)
),
tiers (tier) as (
  values ('simple'::public.package_tier), ('standard'), ('premium'), ('luxury')
),
expanded as (
  select c.id as city_id, sc.id as category_id, t.tier, b.unit,
         -- typical in PKR, rounded to a sensible step for the unit
         case b.unit when 'per_guest' then 10 else 1000 end as step,
         (case t.tier when 'simple' then b.simple_pkr when 'standard' then b.standard_pkr
                      when 'premium' then b.premium_pkr else b.luxury_pkr end) * cf.pct / 100.0 as typical_pkr
  from base b
  join public.service_categories sc on sc.key = b.category_key
  cross join tiers t
  join city_factor cf on true
  join public.cities c on c.slug = cf.slug
)
insert into public.price_estimates (category_id, city_id, package_tier, unit, low_amount, typical_amount, high_amount,
                                    effective_from, is_verified, source_note)
select category_id, city_id, tier, unit,
       (round(typical_pkr * 0.75 / step) * step * 100)::bigint,
       (round(typical_pkr / step) * step * 100)::bigint,
       (round(typical_pkr * 1.35 / step) * step * 100)::bigint,
       current_date, false,
       'SAMPLE — unverified seed data for development. Replace with reviewed figures before launch.'
from expanded;

commit;
