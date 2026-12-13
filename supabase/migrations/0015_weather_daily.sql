-- 0015: daily weather per district (T4.5). Filled by scripts/ingest-weather.ts from
-- Open-Meteo (archive + forecast). Read-only reference data for the dashboard and
-- lib/data/weather.ts; never fetched during a call. Additive.

create table if not exists public.weather_daily (
  district  text not null,            -- same spelling as mandis.district
  date      date not null,            -- Asia/Kolkata calendar day
  rain_mm   numeric,                  -- precipitation_sum
  tmax_c    numeric,
  tmin_c    numeric,
  is_forecast boolean not null default false,  -- true until the archive confirms the day
  source    text not null default 'open-meteo',
  fetched_at timestamptz not null default now(),
  primary key (district, date)
);

alter table public.weather_daily enable row level security;
drop policy if exists read_weather_daily on public.weather_daily;
create policy read_weather_daily on public.weather_daily
  for select using (auth.uid() is not null);
