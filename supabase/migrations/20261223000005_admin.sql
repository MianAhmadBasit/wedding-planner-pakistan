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
