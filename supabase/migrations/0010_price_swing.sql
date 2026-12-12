-- 0010: 12-month price swing per mandi + crop, for the dashboard Prices page.
-- Low / median / high modal price over the last 365 days (Asia/Kolkata dates).
-- security_invoker keeps the prices RLS policy (authenticated users only).

create or replace view public.price_swing_12m
with (security_invoker = true) as
select
  p.mandi_id,
  p.crop_id,
  min(p.modal_price)                                          as low_price,
  percentile_cont(0.5) within group (order by p.modal_price)  as median_price,
  max(p.modal_price)                                          as high_price,
  count(*)                                                    as price_days
from public.prices p
where p.price_date > (now() at time zone 'Asia/Kolkata')::date - 365
group by p.mandi_id, p.crop_id;

revoke all on public.price_swing_12m from anon;
grant select on public.price_swing_12m to authenticated;
