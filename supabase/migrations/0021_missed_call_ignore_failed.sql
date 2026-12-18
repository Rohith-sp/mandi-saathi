-- 0021: (B5) a missed-call claim whose Bolna call failed no longer counts toward the
-- cooldown or the daily caps; (B6) keep call-complete webhooks whose execution id
-- matches no request, so the extraction is not lost.

-- B5: same signature as 0009. Rows with status 'failed' are ignored by every limit.
create or replace function claim_missed_call(
  p_phone text,
  p_cooldown_minutes int,
  p_max_per_phone_per_day int,
  p_max_total_per_day int
) returns uuid
language plpgsql
set search_path = public
as $$
declare
  new_id uuid;
begin
  perform pg_advisory_xact_lock(hashtext('claim_missed_call'));

  if exists (
    select 1 from missed_calls
    where phone = p_phone
      and status <> 'failed'
      and created_at > now() - make_interval(mins => p_cooldown_minutes)
  ) then
    return null;
  end if;

  if (select count(*) from missed_calls
      where phone = p_phone and status <> 'failed'
        and created_at > now() - interval '1 day') >= p_max_per_phone_per_day then
    return null;
  end if;

  if (select count(*) from missed_calls
      where status <> 'failed'
        and created_at > now() - interval '1 day') >= p_max_total_per_day then
    return null;
  end if;

  insert into missed_calls (phone) values (p_phone) returning id into new_id;
  return new_id;
end;
$$;

revoke execute on function claim_missed_call(text, int, int, int) from public, anon, authenticated;
grant execute on function claim_missed_call(text, int, int, int) to service_role;

-- B6: no transcript, no phone number. Ids and the extraction only.
create table bolna_unmatched_webhooks (
  id uuid primary key default gen_random_uuid(),
  execution_id text not null,
  agent_id text,
  received_at timestamptz not null default now(),
  extracted_data jsonb
);
create index bolna_unmatched_webhooks_received_idx on bolna_unmatched_webhooks (received_at desc);

-- Server-only: RLS on, no policies, so only the service role can touch it.
alter table bolna_unmatched_webhooks enable row level security;
