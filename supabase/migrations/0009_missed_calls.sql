-- 0009: missed-call callbacks. A farmer rings a number and hangs up; the
-- telephony provider (or the gateway phone) posts the caller to
-- /api/missed-call, which asks Bolna to call the farmer back.
-- Each accepted callback is one row. claim_missed_call() applies the abuse
-- limits and inserts atomically so concurrent webhooks cannot overshoot them.

create table missed_calls (
  id uuid primary key default gen_random_uuid(),
  phone text not null,                          -- E.164, +91XXXXXXXXXX
  call_id text,                                 -- Bolna execution id once placed
  status text not null default 'claimed',       -- 'claimed' | 'placed' | 'failed'
  created_at timestamptz not null default now()
);
create index missed_calls_phone_created_idx on missed_calls (phone, created_at desc);
create index missed_calls_created_idx on missed_calls (created_at);

-- Server-only table: RLS on, no policies, so only the service role can touch it.
alter table missed_calls enable row level security;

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
  -- One claim at a time: the count-then-insert below is not safe otherwise.
  perform pg_advisory_xact_lock(hashtext('claim_missed_call'));

  if exists (
    select 1 from missed_calls
    where phone = p_phone
      and created_at > now() - make_interval(mins => p_cooldown_minutes)
  ) then
    return null;
  end if;

  if (select count(*) from missed_calls
      where phone = p_phone and created_at > now() - interval '1 day') >= p_max_per_phone_per_day then
    return null;
  end if;

  if (select count(*) from missed_calls
      where created_at > now() - interval '1 day') >= p_max_total_per_day then
    return null;
  end if;

  insert into missed_calls (phone) values (p_phone) returning id into new_id;
  return new_id;
end;
$$;

revoke execute on function claim_missed_call(text, int, int, int) from public, anon, authenticated;
grant execute on function claim_missed_call(text, int, int, int) to service_role;
