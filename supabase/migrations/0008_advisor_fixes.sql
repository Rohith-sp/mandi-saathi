-- 0008: fixes from the Supabase security and performance advisors (2026-12-08).
-- New numbered migration; does not edit applied migrations.
--
-- 1. current_fpo() is SECURITY DEFINER and was executable by anon via
--    /rest/v1/rpc/current_fpo. RLS policies call it as the signed-in user, so
--    authenticated keeps EXECUTE; anon and public lose it.
-- 2. rls_auto_enable() is a SECURITY DEFINER event-trigger helper Supabase adds
--    to new projects. Event triggers do not need EXECUTE grants, so no API role
--    should be able to call it. Guarded: the function may not exist elsewhere.
-- 3. read_mandis / read_prices / read_crops re-evaluated auth.uid() per row.
--    Wrapping it in (select ...) evaluates it once per statement. Same rule.

-- ---------- 1. current_fpo ----------
revoke execute on function public.current_fpo() from public, anon;
grant execute on function public.current_fpo() to authenticated;

-- ---------- 2. rls_auto_enable ----------
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end $$;

-- ---------- 3. read policies ----------
alter policy read_mandis on mandis using ((select auth.uid()) is not null);
alter policy read_prices on prices using ((select auth.uid()) is not null);
alter policy read_crops on crops using ((select auth.uid()) is not null);
