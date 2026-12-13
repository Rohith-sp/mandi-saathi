-- 0016: hand-entered retail prices (T4.6). Each row needs a dated public source URL.
-- Unit: Rs per kg (what stores publish). Mandi prices are Rs per quintal (1 qtl = 100 kg).
-- No scraping: rows are added with scripts/add-retail-price.ts. Additive.

create table if not exists public.retail_prices (
  id          uuid primary key default gen_random_uuid(),
  store       text not null,
  crop_id     text not null references public.crops(id),
  price_rs_per_kg numeric not null check (price_rs_per_kg > 0),
  price_date  date not null,
  source_url  text not null check (source_url ~* '^https?://'),
  note        text,
  created_at  timestamptz not null default now(),
  unique (store, crop_id, price_date)
);
create index if not exists retail_prices_crop_date on public.retail_prices (crop_id, price_date desc);

alter table public.retail_prices enable row level security;
drop policy if exists read_retail_prices on public.retail_prices;
create policy read_retail_prices on public.retail_prices
  for select using (auth.uid() is not null);
