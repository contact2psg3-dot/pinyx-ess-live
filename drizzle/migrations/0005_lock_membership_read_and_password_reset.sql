DROP POLICY IF EXISTS memberships_read ON public.memberships;
CREATE POLICY memberships_read ON public.memberships FOR SELECT TO authenticated USING (
  (user_id = auth.uid() AND active)
  OR public.ess_has_role(organization_id, ARRAY['admin','owner']::public.ess_role[])
  OR (manager_id = auth.uid() AND public.ess_has_role(organization_id, ARRAY['manager']::public.ess_role[]))
);
REVOKE EXECUTE ON FUNCTION public.reset_ess_employee_password(uuid,uuid,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reset_ess_employee_password(uuid,uuid,uuid) TO service_role;