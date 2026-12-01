-- 0006: RLS hardening, dashboard indexes, latest_prices view.
--
-- 0001 left RLS off on crop_aliases, fpos, operators, villages, warehouses
-- and forecasts, so the anon key could read (and, through default grants,
-- write) them. Server routes use the service-role key and are unaffected.

-- ---------- current_fpo(): pinned search_path ----------
-- security definer so it can read operators regardless of the caller's
-- policies; search_path = '' so a caller cannot shadow public.operators.
create or replace function public.current_fpo() returns uuid
language sql stable security definer
set search_path = ''
as $$
  select o.fpo_id from public.operators o where o.user_id = (select auth.uid())
$$;

-- ---------- enable RLS on remaining tables ----------
alter table public.operators    enable row level security;
alter table public.fpos         enable row level security;
alter table public.villages     enable row level security;
alter table public.warehouses   enable row level security;
alter table public.forecasts    enable row level security;
alter table public.crop_aliases enable row level security;

-- operators: each user sees only their own row. No write policies:
-- operator accounts are provisioned with the service role.
drop policy if exists own_operator on public.operators;
create policy own_operator on public.operators
  for select to authenticated using (user_id = (select auth.uid()));

-- fpos: an operator sees only their own FPO.
drop policy if exists own_fpo on public.fpos;
create policy own_fpo on public.fpos
  for select to authenticated using (id = (select public.current_fpo()));

-- Reference data: readable by any signed-in operator.
drop policy if exists read_villages on public.villages;
create policy read_villages on public.villages
  for select to authenticated using (true);
drop policy if exists read_warehouses on public.warehouses;
create policy read_warehouses on public.warehouses
  for select to authenticated using (true);
drop policy if exists read_forecasts on public.forecasts;
create policy read_forecasts on public.forecasts
  for select to authenticated using (true);
drop policy if exists read_crop_aliases on public.crop_aliases;
create policy read_crop_aliases on public.crop_aliases
  for select to authenticated using (true);

-- ---------- FPO-scoped policies: evaluate current_fpo() once per query ----------
drop policy if exists fpo_farmers on public.farmers;
create policy fpo_farmers on public.farmers
  for select to authenticated using (fpo_id = (select public.current_fpo()));

drop policy if exists fpo_requests on public.sale_requests;
create policy fpo_requests on public.sale_requests
  for select to authenticated using (fpo_id = (select public.current_fpo()));

drop policy if exists fpo_pools_r on public.pools;
create policy fpo_pools_r on public.pools
  for select to authenticated using (fpo_id = (select public.current_fpo()));

drop policy if exists fpo_members on public.pool_members;
create policy fpo_members on public.pool_members
  for select to authenticated using (
    exists (
      select 1 from public.pools p
      where p.id = pool_members.pool_id
        and p.fpo_id = (select public.current_fpo())
    )
  );

-- ---------- indexes for dashboard queries and policy joins ----------
create index if not exists sale_requests_fpo_created_idx
  on public.sale_requests (fpo_id, created_at desc);
create index if not exists pools_fpo_created_idx
  on public.pools (fpo_id, created_at desc);
create index if not exists pool_members_sale_request_idx
  on public.pool_members (sale_request_id);
create index if not exists sale_requests_farmer_idx
  on public.sale_requests (farmer_id);
create index if not exists farmers_fpo_idx
  on public.farmers (fpo_id);
create index if not exists warehouses_loc_idx
  on public.warehouses using gist (location);

-- ---------- latest price per (mandi, crop) ----------
-- security_invoker: the caller's RLS on prices/mandis/crops applies.
-- The index below matches the distinct on / order by exactly, so the view
-- reads one index range per pair instead of sorting all of prices.
create index if not exists prices_latest_idx
  on public.prices (mandi_id, crop_id, price_date desc);

create or replace view public.latest_prices
with (security_invoker = true) as
select distinct on (p.mandi_id, p.crop_id)
  p.mandi_id,
  p.crop_id,
  p.modal_price,
  p.price_date,
  m.name      as mandi_name,
  m.district  as district,
  c.name_en   as crop_name_en,
  c.name_kn   as crop_name_kn
from public.prices p
join public.mandis m on m.id = p.mandi_id
join public.crops  c on c.id = p.crop_id
order by p.mandi_id, p.crop_id, p.price_date desc;

revoke all on public.latest_prices from anon;
grant select on public.latest_prices to authenticated;
