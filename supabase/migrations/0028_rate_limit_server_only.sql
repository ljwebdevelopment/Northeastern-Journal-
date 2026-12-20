-- =============================================================================
-- 0028 — Rate limiting is server-only
-- -----------------------------------------------------------------------------
-- `check_rate_limit` (0006) is SECURITY DEFINER and was executable by `anon`
-- and `authenticated`, so anyone could call it through /rest/v1/rpc with any
-- key. That let a stranger use up the budget for someone else's address or IP
-- ("subscribe:email:reader@example.com") and block their signup, and fill
-- `rate_limits` with junk rows.
--
-- Every caller in the app uses the service-role client (newsletter signup,
-- author follow, letters, comments), so only `service_role` keeps EXECUTE.
-- No other function's privileges change.
--
-- Run it in Supabase Dashboard → SQL Editor.
-- =============================================================================

revoke execute on function public.check_rate_limit(text, integer, integer)
  from public, anon, authenticated;

grant execute on function public.check_rate_limit(text, integer, integer)
  to service_role;
