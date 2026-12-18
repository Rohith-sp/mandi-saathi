-- 0019: rain warnings sent by an FPO to its farmers in one region (district, optional taluk).
-- At most one warning per FPO + region per IST day (unique index below); the send route
-- claims the row before sending. Written only by the service role (the route re-checks the
-- operator's FPO); operators can read their own FPO's rows. Additive.

create table if not exists public.weather_alerts (
  id          uuid primary key default gen_random_uuid(),
  fpo_id      uuid not null references public.fpos(id),
  district    text not null,
  taluk       text,                       -- null = whole district
  sent_on     date not null,              -- Asia/Kolkata calendar day
  recipients  int not null default 0,     -- farmers the SMS was queued for
  created_by  uuid references auth.users(id),
  created_at  timestamptz not null default now()
);

create unique index if not exists weather_alerts_once_per_day
  on public.weather_alerts (fpo_id, district, coalesce(taluk, ''), sent_on);

alter table public.weather_alerts enable row level security;
drop policy if exists fpo_weather_alerts on public.weather_alerts;
create policy fpo_weather_alerts on public.weather_alerts
  for select using (fpo_id = public.current_fpo());
