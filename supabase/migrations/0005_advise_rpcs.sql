-- Mandi Saathi — RPCs for /api/advise (latency + correctness).
-- Add a new numbered migration; do not edit applied migrations.
--
-- 1. resolve_village: one round trip, returns lat/lng as numbers (PostgREST
--    returns geography as WKB hex, which the client cannot read).
-- 2. open_requests_near: open sale requests for pooling, spatial filter via
--    st_dwithin so the gist index on sale_requests.location is used.
-- 3. mandi_prices_near: same signature and return type as 0002, now with an
--    st_dwithin prefilter (gist on mandis.location) and no dead ORDER BY.
-- 4. mandi_prices_with_forecast: mandi_prices_near + the forecast row for each
--    mandi, so prices and forecast load in one round trip.
-- 5. Index on prices for the crop + freshness scan.

-- ---------- indexes ----------
create index if not exists prices_crop_date_mandi_idx
  on prices (crop_id, price_date desc, mandi_id);

-- ---------- resolve_village ----------
-- Exact case-insensitive match first (uses villages_name_idx on lower(name)).
-- Fallback: case-insensitive substring match, shortest name first.
-- pg_trgm is not enabled in 0001, so no trigram similarity here.
create or replace function resolve_village(p_name text)
returns table (
  id uuid,
  name text,
  district text,
  fpo_id uuid,
  lat double precision,
  lng double precision
)
language sql stable
set search_path = public, extensions as $$
  with q as (
    select
      lower(btrim(p_name)) as n,
      -- escape LIKE wildcards in caller input
      replace(replace(replace(lower(btrim(p_name)), '\', '\\'), '%', '\%'), '_', '\_') as pat
  ),
  exact as (
    select v.id, v.name, v.district, v.fpo_id,
           extensions.st_y(v.location::extensions.geometry) as lat,
           extensions.st_x(v.location::extensions.geometry) as lng
    from villages v, q
    where q.n <> '' and lower(v.name) = q.n
    order by v.name, v.id
    limit 1
  ),
  fuzzy as (
    select v.id, v.name, v.district, v.fpo_id,
           extensions.st_y(v.location::extensions.geometry) as lat,
           extensions.st_x(v.location::extensions.geometry) as lng
    from villages v, q
    where q.n <> ''
      and not exists (select 1 from exact)
      and lower(v.name) like '%' || q.pat || '%'
    order by length(v.name), v.name, v.id
    limit 1
  )
  select * from exact
  union all
  select * from fuzzy;
$$;

-- ---------- open_requests_near ----------
-- Straight-line radius (CALC_SPEC §3: within POOL_RADIUS_KM of home).
-- p_exclude_call_id skips a previous attempt of the same Bolna call (retries).
create or replace function open_requests_near(
  p_crop_id text,
  p_sale_week date,
  p_lat double precision,
  p_lng double precision,
  p_radius_km double precision,
  p_exclude_call_id text default null
)
returns table (
  id uuid,
  quantity_qtl numeric,
  sale_week date,
  lat double precision,
  lng double precision
)
language sql stable
set search_path = public, extensions as $$
  select
    r.id,
    r.quantity_qtl,
    r.sale_week,
    extensions.st_y(r.location::extensions.geometry) as lat,
    extensions.st_x(r.location::extensions.geometry) as lng
  from sale_requests r
  where r.crop_id = p_crop_id
    and r.sale_week = p_sale_week
    and r.status = 'open'
    and r.pool_interest is distinct from false
    and (p_exclude_call_id is null or r.call_id is distinct from p_exclude_call_id)
    and extensions.st_dwithin(
      r.location,
      extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography,
      p_radius_km * 1000.0
    );
$$;

-- ---------- mandi_prices_near (replaces 0002 body, same signature) ----------
-- distance_km = straight-line km * 1.3 road factor (CALC_SPEC §3), so the
-- straight-line prefilter radius is p_max_km / 1.3.
create or replace function mandi_prices_near(
  p_crop_id text,
  p_lat double precision,
  p_lng double precision,
  p_max_km double precision default 80,
  p_stale_days int default 7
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
  distance_km double precision
)
language sql stable
set search_path = public, extensions as $$
  with pt as (
    select
      extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography as g,
      (now() at time zone 'Asia/Kolkata')::date as today
  ),
  latest as (
    select distinct on (m.id)
      m.id as mandi_id,
      m.name as mandi_name,
      m.district as district,
      p.crop_id as crop_id,
      p.price_date as price_date,
      p.modal_price as modal_price,
      (pt.today - p.price_date) as price_age_days,
      m.commission_pct as commission_pct,
      (extensions.st_distance(m.location, pt.g) / 1000.0) * 1.3 as distance_km
    from pt
    join mandis m
      on extensions.st_dwithin(m.location, pt.g, p_max_km * 1000.0 / 1.3)
    join prices p
      on p.mandi_id = m.id
     and p.crop_id = p_crop_id
     and p.price_date >= pt.today - p_stale_days
    order by m.id, p.price_date desc
  )
  select
    mandi_id, mandi_name, district, crop_id, price_date,
    modal_price, price_age_days, commission_pct, distance_km
  from latest
  where distance_km <= p_max_km
  order by distance_km asc;
$$;

-- ---------- mandi_prices_with_forecast ----------
-- Forecast columns are null when no forecast exists for that mandi.
create or replace function mandi_prices_with_forecast(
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
  years_of_data int
)
language sql stable
set search_path = public, extensions as $$
  select
    n.mandi_id, n.mandi_name, n.district, n.crop_id, n.price_date,
    n.modal_price, n.price_age_days, n.commission_pct, n.distance_km,
    f.r10, f.r50, f.r90, f.years_of_data
  from mandi_prices_near(p_crop_id, p_lat, p_lng, p_max_km, p_stale_days) n
  left join forecasts f
    on f.mandi_id = n.mandi_id
   and f.crop_id = n.crop_id
   and f.iso_week = p_iso_week
   and f.horizon_weeks = p_horizon_weeks
  order by n.distance_km asc;
$$;
