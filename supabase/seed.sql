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
