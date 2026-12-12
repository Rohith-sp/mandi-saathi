-- 0011: read-only operators (public demo login).
-- Session-authenticated mutations (pool confirm) reject read_only operators.
-- RLS already grants authenticated users SELECT only, so no policy change.

alter table public.operators
  add column if not exists read_only boolean not null default false;
