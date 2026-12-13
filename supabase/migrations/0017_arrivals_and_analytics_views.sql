-- 0017: prices.arrivals_tonnes (nullable) + analytics views (T4.7). Additive.
-- NOTE: neither data.gov.in feed carries an arrivals field (checked 13 Dec 2026), so the
-- column stays null until a source that has it (AGMARKNET CSV export) is loaded.
-- Views use security_invoker so the prices RLS policy (authenticated only) applies.

alter table public.prices add column if not exists arrivals_tonnes numeric
  check (arrivals_tonnes is null or arrivals_tonnes >= 0);

-- Seasonality: average modal price per crop x ISO week, with an index against the crop's
-- own all-years mean (100 = typical). Aggregated over every mandi and year.
create or replace view public.analytics_seasonality
with (security_invoker = true) as
with w as (
  select crop_id,
         extract(week from price_date)::int as iso_week,
         modal_price,
         extract(isoyear from price_date)::int as yr
  from public.prices
), crop_mean as (
  select crop_id, avg(modal_price) as mean_price from w group by crop_id
)
select w.crop_id,
       w.iso_week,
       avg(w.modal_price)                            as avg_modal_price,
       round(100 * avg(w.modal_price) / cm.mean_price, 1) as price_index,
       count(*)                                      as price_rows,
       count(distinct w.yr)                          as years,
       (select min(price_date) from public.prices)   as first_date,
       (select max(price_date) from public.prices)   as last_date
from w join crop_mean cm using (crop_id)
group by w.crop_id, w.iso_week, cm.mean_price;

-- Spread between mandis: per crop and month, mean of daily (max - min) modal price across
-- mandis reporting the same day (days with >= 2 mandis only).
create or replace view public.analytics_spread_monthly
with (security_invoker = true) as
with d as (
  select crop_id, price_date,
         max(modal_price) - min(modal_price) as spread,
         avg(modal_price)                    as mean_price,
         count(*)                            as mandis
  from public.prices
  group by crop_id, price_date
  having count(*) >= 2
)
select crop_id,
       date_trunc('month', price_date)::date as month,
       round(avg(spread))                    as avg_spread_rs_per_qtl,
       round(100 * avg(spread / nullif(mean_price, 0)), 1) as avg_spread_pct,
       count(*)                              as days,
       round(avg(mandis), 1)                 as avg_mandis
from d
group by crop_id, date_trunc('month', price_date);

-- Volatility: per mandi and crop over the last 365 days: mean, stddev, coefficient of
-- variation (stddev / mean, %) of the daily modal price.
create or replace view public.analytics_volatility_12m
with (security_invoker = true) as
select p.mandi_id, m.name as mandi_name, p.crop_id,
       round(avg(p.modal_price))                       as mean_price,
       round(stddev_samp(p.modal_price))               as stddev_price,
       round(100 * stddev_samp(p.modal_price) / nullif(avg(p.modal_price), 0), 1) as cv_pct,
       count(*)                                        as price_days,
       min(p.price_date)                               as first_date,
       max(p.price_date)                               as last_date
from public.prices p join public.mandis m on m.id = p.mandi_id
where p.price_date > (now() at time zone 'Asia/Kolkata')::date - 365
group by p.mandi_id, m.name, p.crop_id
having count(*) >= 2;

-- Arrivals against price: per crop and month; rows only where arrivals are known.
create or replace view public.analytics_arrivals_monthly
with (security_invoker = true) as
select crop_id,
       date_trunc('month', price_date)::date as month,
       round(avg(modal_price))               as avg_modal_price,
       round(sum(arrivals_tonnes), 1)        as arrivals_tonnes,
       count(*)                              as price_rows
from public.prices
where arrivals_tonnes is not null
group by crop_id, date_trunc('month', price_date);

revoke all on public.analytics_seasonality, public.analytics_spread_monthly,
  public.analytics_volatility_12m, public.analytics_arrivals_monthly from anon;
grant select on public.analytics_seasonality, public.analytics_spread_monthly,
  public.analytics_volatility_12m, public.analytics_arrivals_monthly to authenticated;
