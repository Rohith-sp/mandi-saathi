-- 0020: warehouse-loan leads. One lead per sale request where the farmer said yes to the loan
-- question. A trigger creates it, so call-complete needs no change. estimated_loan_rs and
-- warehouse_name come from the engine's storage_note saved in sale_requests.options (never
-- recomputed here); null when the note is absent. Details are filled by the loan agent call
-- (/api/bolna/loan-details) or by hand. Writes go through the service role (the routes
-- re-check the operator's FPO and refuse the read-only demo login); operators can read their
-- own FPO's rows. Additive.

create table if not exists public.loan_leads (
  id               uuid primary key default gen_random_uuid(),
  fpo_id           uuid not null references public.fpos(id),
  sale_request_id  uuid not null unique references public.sale_requests(id) on delete cascade,
  status           text not null default 'interested'
    check (status in ('interested','details_collected','documents_sent','sent_to_bank','approved','rejected')),
  has_kcc          boolean,
  bank_name        text,
  land_tenure      text check (land_tenure in ('own','lease','other')),
  store_months     int,
  overdue_loan     boolean,
  estimated_loan_rs int,
  warehouse_name   text,
  details_call_id  text,
  notes            text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create index if not exists loan_leads_fpo_created on public.loan_leads (fpo_id, created_at desc);
create index if not exists loan_leads_details_call on public.loan_leads (details_call_id);

alter table public.loan_leads enable row level security;
drop policy if exists fpo_loan_leads on public.loan_leads;
create policy fpo_loan_leads on public.loan_leads
  for select using (fpo_id = public.current_fpo());

create or replace function public.create_loan_lead() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  note jsonb := new.options -> 'storage_note';
  loan_text text;
begin
  if new.loan_interest is distinct from 'yes' or new.fpo_id is null then
    return new;
  end if;
  if jsonb_typeof(note) is distinct from 'object' then
    note := null;
  end if;
  loan_text := note ->> 'loan_rupees';
  insert into public.loan_leads (fpo_id, sale_request_id, estimated_loan_rs, warehouse_name)
  values (
    new.fpo_id,
    new.id,
    case when loan_text ~ '^[0-9]+(\.[0-9]+)?$' then round(loan_text::numeric)::int end,
    nullif(note ->> 'warehouse', '')
  )
  on conflict (sale_request_id) do nothing;
  return new;
end $$;

drop trigger if exists sale_requests_loan_lead on public.sale_requests;
create trigger sale_requests_loan_lead
  after insert or update of loan_interest on public.sale_requests
  for each row when (new.loan_interest = 'yes')
  execute function public.create_loan_lead();

-- Backfill: requests that already answered yes.
insert into public.loan_leads (fpo_id, sale_request_id, estimated_loan_rs, warehouse_name)
select sr.fpo_id, sr.id,
  case when sr.options -> 'storage_note' ->> 'loan_rupees' ~ '^[0-9]+(\.[0-9]+)?$'
       then round((sr.options -> 'storage_note' ->> 'loan_rupees')::numeric)::int end,
  nullif(sr.options -> 'storage_note' ->> 'warehouse', '')
from public.sale_requests sr
where sr.loan_interest = 'yes' and sr.fpo_id is not null
on conflict (sale_request_id) do nothing;
