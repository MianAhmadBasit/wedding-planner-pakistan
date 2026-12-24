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
