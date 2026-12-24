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
