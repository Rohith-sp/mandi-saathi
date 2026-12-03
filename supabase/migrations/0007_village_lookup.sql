-- 0007: village keys and lookup for real (open-data) village lists.
-- New numbered migration; does not edit applied migrations.
--
-- 1. villages.source_id. Village names repeat inside a district (Kolar has
--    four Hosahallis), so (name, district) from 0003 cannot be the natural
--    key. Use the source record id instead: Census 2011 village code,
--    soi:<OBJECTID>, hq:<kind>:<district>:<name>, or manual:<district>:<name>.
-- 2. village_candidates replaces resolve_village (0005) for /api/advise.
--    resolve_village returned the first exact match (a silent guess when the
--    name repeats) and fell back to a substring match ("hosa" matches every
--    Hosahalli/Hosakote). This returns ranked candidates; lib/data/advise.ts
--    decides whether the match is unambiguous. resolve_village is kept so
--    nothing that still calls it breaks.

-- ---------- 1. source_id ----------
alter table villages add column if not exists source_id text;
update villages
  set source_id = 'manual:' || lower(district) || ':' || lower(name)
  where source_id is null;
alter table villages alter column source_id set not null;
create unique index if not exists villages_source_id on villages (source_id);
drop index if exists villages_name_district;

-- ---------- 2. village_candidates ----------
create extension if not exists pg_trgm with schema extensions;

create index if not exists villages_name_trgm
  on villages using gin (lower(name) extensions.gin_trgm_ops);
create index if not exists villages_district_lower_idx on villages (lower(district));

-- score = 1 for an exact (case-insensitive) name, else trigram similarity.
-- p_district / p_taluk are what the farmer said. The taluk filter is loose on
-- purpose (Mulbagal / Mulabagilu); the caller re-checks the spelling. HQ rows
-- carry no taluk: they are the taluk town itself.
drop function if exists village_candidates(text, text, int, real, text);
create or replace function village_candidates(
  p_name text,
  p_district text default null,
  p_limit int default 20,
  p_min_score real default 0.45,
  p_taluk text default null
)
returns table (
  id uuid,
  name text,
  district text,
  taluk text,
  fpo_id uuid,
  lat double precision,
  lng double precision,
  score real,
  source_id text
)
language sql stable
set search_path = public, extensions as $$
  select v.id, v.name, v.district, v.taluk, v.fpo_id,
         extensions.st_y(v.location::extensions.geometry) as lat,
         extensions.st_x(v.location::extensions.geometry) as lng,
         case when lower(v.name) = lower(btrim(p_name)) then 1::real
              else extensions.similarity(lower(v.name), lower(btrim(p_name))) end as score,
         v.source_id
  from villages v
  where btrim(coalesce(p_name, '')) <> ''
    and (p_district is null or lower(v.district) = lower(btrim(p_district)))
    and (p_taluk is null
         or extensions.similarity(lower(coalesce(v.taluk, v.name)), lower(btrim(p_taluk))) >= 0.3)
    and (lower(v.name) = lower(btrim(p_name))
         or extensions.similarity(lower(v.name), lower(btrim(p_name))) >= p_min_score)
  order by score desc, v.name, v.id
  limit p_limit;
$$;

-- Server only (service role), like the other advise RPCs.
revoke all on function village_candidates(text, text, int, real, text) from public, anon, authenticated;
grant execute on function village_candidates(text, text, int, real, text) to service_role;
