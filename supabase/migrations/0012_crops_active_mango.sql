-- 0012: M4 T4.1. Crops get an `active` flag; tur goes off (row kept: prices,
-- forecasts and past requests point to it); mango is added.
-- Additive. Mirrors lib/calc/config.ts CROPS.

alter table public.crops add column if not exists active boolean not null default true;

update public.crops set active = false where id = 'tur';

-- Mango: not storable. transit_loss_pct 0.025 = NABCONS 2022 market-stage loss
-- for mango (2.50%), as reported; same sourcing level as tomato (config.ts).
-- name_kn needs Kannada review.
insert into public.crops (id, name_en, name_kn, storable, transit_loss_pct, storage_loss_pct_per_month, active)
values ('mango', 'Mango', 'ಮಾವು', false, 0.025, 0, true)
on conflict (id) do nothing;

-- data.gov.in commodity name -> crop. Ingest needs the same alias in
-- lib/ingest places/aliases (owner of scripts/ingest-*.ts).
insert into public.crop_aliases (alias, crop_id) values ('Mango', 'mango')
on conflict (alias) do nothing;

-- Keep the tomato row in step with config.ts (NABCONS market-stage 3.25%).
update public.crops set transit_loss_pct = 0.0325 where id = 'tomato' and transit_loss_pct = 0.03;
