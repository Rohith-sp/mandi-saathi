-- 0023: create_loan_lead() is a trigger function (0020). It is SECURITY DEFINER, so it must not
-- be callable through /rest/v1/rpc. Triggers still fire: EXECUTE is checked only when the
-- trigger is created, not when it runs.
revoke execute on function public.create_loan_lead() from public, anon, authenticated;
