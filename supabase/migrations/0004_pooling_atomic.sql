-- Mandi Saathi — atomic pooling + pool-call tracking
-- Add a new numbered migration; do not edit applied migrations.
--
-- 1. pool_members gets the Bolna execution id of the confirmation call and the
--    result of starting that call, so /api/bolna/call-complete can set
--    response = 'no_answer' for members who never answered.
-- 2. create_pool_atomic(): locks the member sale_requests, inserts the pool and
--    all members in one transaction, marks requests pooled. Safe for cron
--    reruns and concurrent runs: returns null (skip) when any member is no
--    longer open or is already in a non-cancelled pool.
-- 3. Read helpers for the pooling cron that return lat/lng as numbers
--    (PostgREST does not return geography columns as coordinates).
--
-- All functions run as the caller (no security definer). Execute is limited
-- to service_role; the cron and Bolna routes use the service-role client.

alter table pool_members add column if not exists bolna_call_id text;
alter table pool_members add column if not exists call_status text
  check (call_status in ('started', 'failed'));
create unique index if not exists pool_members_bolna_call_id
  on pool_members (bolna_call_id) where bolna_call_id is not null;

-- ---------- write: create one pool atomically ----------
create or replace function create_pool_atomic(
  p_fpo_id uuid,
  p_crop_id text,
  p_type text,
  p_target_mandi_id uuid,
  p_target_warehouse_id uuid,
  p_total_qtl numeric,
  p_sale_week date,
  p_member_ids uuid[]
)
returns uuid
language plpgsql
set search_path = public
as $$
declare
  v_n int := coalesce(array_length(p_member_ids, 1), 0);
  v_count int;
  v_pool_id uuid;
begin
  if v_n = 0 then
    raise exception 'create_pool_atomic: empty member list';
  end if;
  if (select count(distinct m) from unnest(p_member_ids) as m) <> v_n then
    raise exception 'create_pool_atomic: duplicate member ids';
  end if;

  -- Lock member rows in id order (deadlock-safe across concurrent runs).
  perform 1 from sale_requests
   where id = any(p_member_ids)
   order by id
   for update;

  select count(*) into v_count
    from sale_requests sr
   where sr.id = any(p_member_ids)
     and sr.status = 'open'
     and not exists (
       select 1 from pool_members pm
         join pools p on p.id = pm.pool_id
        where pm.sale_request_id = sr.id and p.status <> 'cancelled'
     );
  if v_count <> v_n then
    return null; -- some member already pooled or closed: skip this pool
  end if;

  insert into pools (fpo_id, crop_id, type, target_mandi_id, target_warehouse_id,
                     total_qtl, sale_week, status)
  values (p_fpo_id, p_crop_id, p_type, p_target_mandi_id, p_target_warehouse_id,
          p_total_qtl, p_sale_week, 'proposed')
  returning id into v_pool_id;

  insert into pool_members (pool_id, sale_request_id, response)
  select v_pool_id, m, 'pending' from unnest(p_member_ids) as m;
  get diagnostics v_count = row_count;
  if v_count <> v_n then
    raise exception 'create_pool_atomic: inserted % members, expected %', v_count, v_n;
  end if;

  update sale_requests set status = 'pooled'
   where id = any(p_member_ids) and status = 'open';
  get diagnostics v_count = row_count;
  if v_count <> v_n then
    raise exception 'create_pool_atomic: pooled % requests, expected %', v_count, v_n;
  end if;

  return v_pool_id;
end;
$$;

-- ---------- read: open requests that can still be pooled ----------
-- Current or future sale weeks only (sale_week = Monday of target week, IST).
create or replace function pooling_candidates()
returns table (
  id uuid,
  fpo_id uuid,
  crop_id text,
  quantity_qtl numeric,
  lat double precision,
  lng double precision,
  sale_week date,
  pool_interest boolean
)
language sql stable
set search_path = public, extensions
as $$
  select sr.id, sr.fpo_id, sr.crop_id, sr.quantity_qtl,
         extensions.st_y(sr.location::extensions.geometry) as lat,
         extensions.st_x(sr.location::extensions.geometry) as lng,
         sr.sale_week, sr.pool_interest
    from sale_requests sr
   where sr.status = 'open'
     and sr.pool_interest is not false
     and sr.sale_week >= date_trunc('week', (now() at time zone 'Asia/Kolkata'))::date
     and not exists (
       select 1 from pool_members pm
         join pools p on p.id = pm.pool_id
        where pm.sale_request_id = sr.id and p.status <> 'cancelled'
     )
   order by sr.quantity_qtl desc, sr.id asc;
$$;

-- ---------- read: latest non-stale price per (mandi, crop) ----------
create or replace function pooling_mandi_prices(
  p_crop_ids text[],
  p_stale_days int default 7
)
returns table (
  mandi_id uuid,
  mandi_name text,
  crop_id text,
  lat double precision,
  lng double precision,
  modal_price numeric,
  price_date date,
  price_age_days int,
  commission_pct numeric
)
language sql stable
set search_path = public, extensions
as $$
  select distinct on (p.mandi_id, p.crop_id)
         m.id, m.name, p.crop_id,
         extensions.st_y(m.location::extensions.geometry),
         extensions.st_x(m.location::extensions.geometry),
         p.modal_price, p.price_date,
         ((now() at time zone 'Asia/Kolkata')::date - p.price_date),
         m.commission_pct
    from prices p
    join mandis m on m.id = p.mandi_id
   where p.crop_id = any(p_crop_ids)
     and p.price_date >= ((now() at time zone 'Asia/Kolkata')::date - p_stale_days)
   order by p.mandi_id, p.crop_id, p.price_date desc;
$$;

-- ---------- read: warehouses with coordinates ----------
create or replace function pooling_warehouses()
returns table (
  id uuid,
  name text,
  lat double precision,
  lng double precision,
  wdra_registered boolean,
  charge_per_qtl_month numeric
)
language sql stable
set search_path = public, extensions
as $$
  select w.id, w.name,
         extensions.st_y(w.location::extensions.geometry),
         extensions.st_x(w.location::extensions.geometry),
         w.wdra_registered, w.charge_per_qtl_month
    from warehouses w
   order by w.id;
$$;

revoke all on function create_pool_atomic(uuid, text, text, uuid, uuid, numeric, date, uuid[]) from public, anon, authenticated;
revoke all on function pooling_candidates() from public, anon, authenticated;
revoke all on function pooling_mandi_prices(text[], int) from public, anon, authenticated;
revoke all on function pooling_warehouses() from public, anon, authenticated;
grant execute on function create_pool_atomic(uuid, text, text, uuid, uuid, numeric, date, uuid[]) to service_role;
grant execute on function pooling_candidates() to service_role;
grant execute on function pooling_mandi_prices(text[], int) to service_role;
grant execute on function pooling_warehouses() to service_role;
