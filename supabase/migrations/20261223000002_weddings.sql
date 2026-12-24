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
