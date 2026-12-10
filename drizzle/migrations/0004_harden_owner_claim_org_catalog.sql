CREATE OR REPLACE FUNCTION public.claim_ess_owner(p_user_id uuid, p_login_id text, p_company_name text, p_company_code text)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE org uuid;
BEGIN
  IF auth.uid() IS NULL OR p_user_id IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'Not authorized'; END IF;
  IF EXISTS(SELECT 1 FROM public.user_roles WHERE role = 'owner') THEN RAISE EXCEPTION 'An owner account already exists'; END IF;
  IF p_login_id !~ '^[A-Z0-9][A-Z0-9_-]{2,29}$' THEN RAISE EXCEPTION 'Login id must be 3-30 letters, numbers, - or _'; END IF;
  IF EXISTS(SELECT 1 FROM public.ess_logins WHERE login_id = p_login_id) THEN RAISE EXCEPTION 'Login id already used'; END IF;
  IF length(trim(p_company_name)) < 2 OR p_company_code !~ '^[A-Z0-9_-]{3,30}$' THEN RAISE EXCEPTION 'Enter a company name and a valid company code'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id = p_user_id) THEN RAISE EXCEPTION 'Account not found'; END IF;
  INSERT INTO public.organizations(name, code) VALUES(trim(p_company_name), p_company_code) RETURNING id INTO org;
  INSERT INTO public.ess_logins(login_id, user_id, organization_id) VALUES(p_login_id, p_user_id, org);
  INSERT INTO public.memberships(organization_id,user_id,employee_code,must_change_password) VALUES(org, p_user_id, p_login_id, false);
  INSERT INTO public.user_roles(organization_id,user_id,role) VALUES(org, p_user_id, 'owner');
  INSERT INTO public.employee_access(organization_id,user_id,feature,enabled)
    SELECT org, p_user_id, key, true FROM public.feature_catalog
    ON CONFLICT(organization_id,user_id,feature) DO UPDATE SET enabled = true;
  INSERT INTO public.access_audit(organization_id,actor_id,employee_id,action,before_rights,after_rights,reason)
    VALUES(org, p_user_id, p_user_id, 'owner_claimed', '{}'::jsonb, jsonb_build_object('login_id', p_login_id, 'company_code', p_company_code), '');
  RETURN org;
END $function$;
REVOKE EXECUTE ON FUNCTION public.claim_ess_owner(uuid,text,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_ess_owner(uuid,text,text,text) TO service_role;

DROP POLICY IF EXISTS organizations_member ON public.organizations;
CREATE POLICY organizations_member ON public.organizations FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.memberships m WHERE m.organization_id = organizations.id AND m.user_id = auth.uid() AND m.active));

DROP POLICY IF EXISTS feature_catalog_read ON public.feature_catalog;
CREATE POLICY feature_catalog_read ON public.feature_catalog FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.memberships m WHERE m.user_id = auth.uid() AND m.active));