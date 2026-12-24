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
