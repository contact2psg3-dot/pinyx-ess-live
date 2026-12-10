REVOKE EXECUTE ON FUNCTION public.ess_v2_apply(public.ess_requests) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ess_v2_apply(public.ess_requests) TO service_role;