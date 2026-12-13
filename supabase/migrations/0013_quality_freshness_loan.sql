-- 0013: M4 T4.4 + T4.3. Quality grade, days since harvest and loan interest on
-- sale_requests; mandi_prices_with_forecast also returns the day's min and max
-- price so the grade can pick min (low), modal (medium) or max (good).
-- Additive for callers: two extra trailing columns.

alter table public.sale_requests
  add column if not exists quality text check (quality in ('good', 'medium', 'low')),
  add column if not exists days_since_harvest int check (days_since_harvest >= 0),
  add column if not exists loan_interest text check (loan_interest in ('yes', 'no', 'not_asked'));

drop function if exists public.mandi_prices_with_forecast(text, double precision, double precision, double precision, int, int, int);

create function public.mandi_prices_with_forecast(
  p_crop_id text,
  p_lat double precision,
  p_lng double precision,
  p_max_km double precision,
  p_stale_days int,
  p_iso_week int,
  p_horizon_weeks int
)
returns table (
  mandi_id uuid,
  mandi_name text,
  district text,
  crop_id text,
  price_date date,
  modal_price numeric,
  price_age_days int,
  commission_pct numeric,
  distance_km double precision,
  r10 numeric,
  r50 numeric,
  r90 numeric,
  years_of_data int,
  min_price numeric,
  max_price numeric
)
language sql stable
set search_path = public, extensions as $$
  select
    n.mandi_id, n.mandi_name, n.district, n.crop_id, n.price_date,
    n.modal_price, n.price_age_days, n.commission_pct, n.distance_km,
    f.r10, f.r50, f.r90, f.years_of_data,
    p.min_price, p.max_price
  from mandi_prices_near(p_crop_id, p_lat, p_lng, p_max_km, p_stale_days) n
  left join forecasts f
    on f.mandi_id = n.mandi_id
   and f.crop_id = n.crop_id
   and f.iso_week = p_iso_week
   and f.horizon_weeks = p_horizon_weeks
  left join prices p
    on p.mandi_id = n.mandi_id
   and p.crop_id = n.crop_id
   and p.price_date = n.price_date
  order by n.distance_km asc;
$$;

-- Same exposure as before 0013 (service role reads it in /api/advise).
revoke all on function public.mandi_prices_with_forecast(text, double precision, double precision, double precision, int, int, int) from public, anon, authenticated;
grant execute on function public.mandi_prices_with_forecast(text, double precision, double precision, double precision, int, int, int) to service_role;
