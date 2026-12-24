-- pgTAP: row-level security and financial rules.
-- Run with: pnpm db:test   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(45);

-- ---------------------------------------------------------------------
-- Fixtures: three users (A owner, B stranger, C invited viewer)
-- ---------------------------------------------------------------------
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'authenticated', 'authenticated', 'a@test.pk', '{"full_name":"Ayesha"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'authenticated', 'authenticated', 'b@test.pk', '{"full_name":"Bilal"}',  now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'cccccccc-cccc-cccc-cccc-cccccccccccc', 'authenticated', 'authenticated', 'c@test.pk', '{"full_name":"Chachi"}', now(), now());

create or replace function pg_temp.login(p_id uuid, p_email text) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims',
    json_build_object('sub', p_id, 'email', p_email, 'role', 'authenticated')::text, true);
end $$;
grant execute on all functions in schema pg_temp to authenticated, anon;

select is((select count(*)::int from public.user_roles where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and role = 'customer'),
          1, 'signup trigger grants customer role');
select is((select full_name from public.profiles where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
          'Ayesha', 'signup trigger creates profile');

-- ---------------------------------------------------------------------
-- A creates a wedding
-- ---------------------------------------------------------------------
select pg_temp.login('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a@test.pk');

create temp table t_ids (k text primary key, v uuid) on commit drop;
grant all on t_ids to authenticated;

insert into t_ids values ('wedding', public.create_wedding(
  'Ayesha & Omar', (current_date + 200), false,
  (select id from public.cities where slug = 'lahore'), null, 300, 150000000, 'standard',
  '[{"event_type":"mehndi"},{"event_type":"baraat"},{"event_type":"walima"}]'::jsonb));

select is((select count(*)::int from public.weddings), 1, 'owner sees own wedding');
select is((select count(*)::int from public.events where wedding_id = (select v from t_ids where k='wedding')), 3, 'events created');
select is((select count(*)::int from public.budget_categories where wedding_id = (select v from t_ids where k='wedding')), 14, 'default categories created');
select is((select count(*)::int from public.wedding_tasks where wedding_id = (select v from t_ids where k='wedding')), 11, 'checklist created from templates');
select is((select member_role::text from public.wedding_members where wedding_id = (select v from t_ids where k='wedding')), 'owner', 'owner membership created');

insert into t_ids values ('cat_venue', (select id from public.budget_categories
  where wedding_id = (select v from t_ids where k='wedding') and name = 'Venue / hall / marquee'));
insert into t_ids values ('cat_cloth', (select id from public.budget_categories
  where wedding_id = (select v from t_ids where k='wedding') and name = 'Bridal clothing and accessories'));

-- Plan: venue 600,000 PKR
update public.budget_categories set planned_amount = 60000000 where id = (select v from t_ids where k='cat_venue');

-- ---------------------------------------------------------------------
-- Expense + payments
-- ---------------------------------------------------------------------
with x as (
  insert into public.expenses (wedding_id, category_id, title, amount, due_date)
  values ((select v from t_ids where k='wedding'), (select v from t_ids where k='cat_cloth'), 'Bridal dress', 10000000, current_date + 10)
  returning id)
insert into t_ids select 'expense', id from x;

insert into public.payments (wedding_id, expense_id, amount, method)
values ((select v from t_ids where k='wedding'), (select v from t_ids where k='expense'), 4000000, 'cash');

select is((select payment_status from public.expense_balances where expense_id = (select v from t_ids where k='expense')),
          'partially_paid', 'partial payment => partially_paid');
select is((select balance from public.expense_balances where expense_id = (select v from t_ids where k='expense')),
          6000000::bigint, 'balance after partial payment');

select throws_like(
  $$ insert into public.payments (wedding_id, expense_id, amount) values ((select v from t_ids where k='wedding'), (select v from t_ids where k='expense'), 7000000) $$,
  'Payment exceeds the remaining balance%', 'overpayment rejected');
select throws_like(
  $$ insert into public.payments (wedding_id, expense_id, amount, direction) values ((select v from t_ids where k='wedding'), (select v from t_ids where k='expense'), 5000000, 'refund') $$,
  'Refund exceeds the amount paid%', 'refund above paid rejected');
select throws_like(
  $$ update public.payments set amount = 1 where expense_id = (select v from t_ids where k='expense') $$,
  'Payment amount and target cannot be changed%', 'payment amount is immutable');
select throws_like(
  $$ delete from public.expenses where id = (select v from t_ids where k='expense') $$,
  'This record has recorded payments%', 'expense with payments cannot be deleted');
select throws_like(
  $$ update public.expenses set amount = 1000000 where id = (select v from t_ids where k='expense') $$,
  'Expense amount cannot be less than the amount already paid%', 'expense cannot drop below paid');

insert into public.payments (wedding_id, expense_id, amount, method)
values ((select v from t_ids where k='wedding'), (select v from t_ids where k='expense'), 6000000, 'bank_transfer');
select is((select payment_status from public.expense_balances where expense_id = (select v from t_ids where k='expense')),
          'paid', 'full payment => paid');

-- ---------------------------------------------------------------------
-- Booking (commitment) + instalments
-- ---------------------------------------------------------------------
with x as (
  insert into public.bookings (wedding_id, category_id, vendor_name, title, agreed_amount, status)
  values ((select v from t_ids where k='wedding'), (select v from t_ids where k='cat_venue'), 'Grand Marquee', 'Baraat hall', 50000000, 'confirmed')
  returning id)
insert into t_ids select 'booking', id from x;

insert into public.booking_instalments (booking_id, wedding_id, kind, label, amount, due_date) values
  ((select v from t_ids where k='booking'), (select v from t_ids where k='wedding'), 'deposit', 'Deposit', 10000000, current_date - 1),
  ((select v from t_ids where k='booking'), (select v from t_ids where k='wedding'), 'final', 'Final balance', 40000000, current_date + 30);

select throws_like(
  $$ insert into public.booking_instalments (booking_id, wedding_id, label, amount) values ((select v from t_ids where k='booking'), (select v from t_ids where k='wedding'), 'Extra', 1) $$,
  'Scheduled instalments cannot exceed%', 'instalments cannot exceed agreed amount');

select is((select payment_status from public.booking_instalment_status where booking_id = (select v from t_ids where k='booking') and kind = 'deposit'),
          'overdue', 'unpaid past-due deposit => overdue');

insert into public.payments (wedding_id, booking_id, amount, method)
values ((select v from t_ids where k='wedding'), (select v from t_ids where k='booking'), 10000000, 'bank_transfer');

select is((select payment_status from public.booking_instalment_status where booking_id = (select v from t_ids where k='booking') and kind = 'deposit'),
          'paid', 'deposit allocated from booking payment');

-- ---------------------------------------------------------------------
-- Dashboard summary: distinct metrics, never one "spent" number
-- ---------------------------------------------------------------------
select is((select total_budget from public.wedding_financial_summary((select v from t_ids where k='wedding'))), 150000000::bigint, 'summary: budget');
select is((select committed_total from public.wedding_financial_summary((select v from t_ids where k='wedding'))), 50000000::bigint, 'summary: committed = confirmed bookings');
select is((select actual_expense_total from public.wedding_financial_summary((select v from t_ids where k='wedding'))), 10000000::bigint, 'summary: actual = expenses');
select is((select paid_total from public.wedding_financial_summary((select v from t_ids where k='wedding'))), 20000000::bigint, 'summary: paid = net payments');
select is((select outstanding_total from public.wedding_financial_summary((select v from t_ids where k='wedding'))), 40000000::bigint, 'summary: outstanding');
-- projected: venue max(600k planned, 500k committed) = 600k; clothing max(0, 100k) = 100k => 700k
select is((select projected_total from public.wedding_financial_summary((select v from t_ids where k='wedding'))), 70000000::bigint, 'summary: projected');
select is((select remaining_budget from public.wedding_financial_summary((select v from t_ids where k='wedding'))), 80000000::bigint, 'summary: remaining = budget - projected');
select is((select health from public.wedding_financial_summary((select v from t_ids where k='wedding'))), 'on_track', 'summary: health on track');

-- Near limit at threshold
update public.weddings set total_budget = 75000000 where id = (select v from t_ids where k='wedding');
select is((select health from public.wedding_financial_summary((select v from t_ids where k='wedding'))), 'near_limit', 'health: near limit at >= 90%');
update public.weddings set total_budget = 60000000 where id = (select v from t_ids where k='wedding');
select is((select health from public.wedding_financial_summary((select v from t_ids where k='wedding'))), 'over_budget', 'health: over budget');

-- Invite C as viewer
with x as (
  insert into public.wedding_invitations (wedding_id, email, member_role, invited_by)
  values ((select v from t_ids where k='wedding'), 'c@test.pk', 'viewer', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')
  returning token)
insert into t_ids select 'invite', token from x;

-- A cannot grant itself roles or edit prices
select throws_ok($$ insert into public.user_roles (user_id, role) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'admin') $$,
                 '42501', null, 'user cannot self-assign admin');
select throws_ok($$ select * from public.admin_platform_stats() $$, '42501', null, 'non-admin blocked from admin RPC');
select throws_ok(
  $$ insert into public.price_estimates (category_id, city_id, package_tier, unit, low_amount, typical_amount, high_amount)
     select id, (select id from public.cities limit 1), 'simple', 'package', 1, 2, 3 from public.service_categories limit 1 $$,
  '42501', null, 'non-admin cannot write prices');

select lives_ok($$ select public.complete_onboarding('Ayesha K', '+923001234567', null, 'en', 'vendor') $$, 'onboarding RPC runs');
select is((select array_agg(role::text order by role) from public.user_roles where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
          array['customer', 'vendor'], 'onboarding adds only non-admin roles');

-- ---------------------------------------------------------------------
-- B (stranger) cannot see or change A's wedding
-- ---------------------------------------------------------------------
select pg_temp.login('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b@test.pk');

select is((select count(*)::int from public.weddings), 0, 'stranger sees no weddings');
select is((select count(*)::int from public.expenses), 0, 'stranger sees no expenses');
select is((select count(*)::int from public.wedding_financial_summary((select v from t_ids where k='wedding'))), 0, 'stranger gets no summary');
select throws_ok(
  $$ insert into public.events (wedding_id, event_type, title) values ((select v from t_ids where k='wedding'), 'custom', 'Hack') $$,
  '42501', null, 'stranger cannot add events');
select throws_ok(
  $$ insert into public.payments (wedding_id, expense_id, amount) values ((select v from t_ids where k='wedding'), (select v from t_ids where k='expense'), 1) $$,
  '42501', null, 'stranger cannot record payments');
select is_empty($$ update public.weddings set total_budget = 1 where id = (select v from t_ids where k='wedding') returning 1 $$,
          'stranger cannot update wedding');
select throws_like($$ select public.accept_wedding_invitation((select v from t_ids where k='invite')) $$,
                   'Invitation not found%', 'invitation bound to invitee email');

-- ---------------------------------------------------------------------
-- C accepts viewer invitation: read-only
-- ---------------------------------------------------------------------
select pg_temp.login('cccccccc-cccc-cccc-cccc-cccccccccccc', 'c@test.pk');
select lives_ok($$ select public.accept_wedding_invitation((select v from t_ids where k='invite')) $$, 'invitee accepts invitation');
select is((select count(*)::int from public.weddings), 1, 'viewer can read wedding');
select throws_ok(
  $$ insert into public.expenses (wedding_id, category_id, title, amount) values ((select v from t_ids where k='wedding'), (select v from t_ids where k='cat_cloth'), 'x', 100) $$,
  '42501', null, 'viewer cannot add expenses');

-- ---------------------------------------------------------------------
-- Anonymous: reference data yes, private data no
-- ---------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', null, true);
set local role anon;
select ok((select count(*) from public.price_estimates) > 0, 'anon can read active price estimates');
select throws_ok($$ select count(*) from public.weddings $$, '42501', null, 'anon cannot read weddings');

select * from finish();
rollback;
