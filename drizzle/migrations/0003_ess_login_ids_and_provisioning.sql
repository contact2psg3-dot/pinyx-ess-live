CREATE TABLE public.ess_logins (
  login_id text PRIMARY KEY,
  user_id uuid UNIQUE,
  organization_id uuid NOT NULL REFERENCES public.organizations(id),
  reserved_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ess_login_shape CHECK (login_id ~ '^[A-Z0-9][A-Z0-9_-]{2,29}$')
);
ALTER TABLE public.ess_logins ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.ess_logins TO service_role;

CREATE FUNCTION public.ess_owner_exists() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS(SELECT 1 FROM public.user_roles WHERE role = 'owner')
$$;

CREATE FUNCTION public.reserve_ess_login(p_org uuid, p_prefix text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n integer; candidate text;
BEGIN
  IF p_prefix IS NULL OR p_prefix !~ '^[A-Z0-9][A-Z0-9_-]{1,18}$' THEN RAISE EXCEPTION 'Invalid employee login prefix'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.organizations WHERE id = p_org) THEN RAISE EXCEPTION 'Unknown company'; END IF;
  FOR n IN 1..500 LOOP
    candidate := p_prefix || '-' || lpad(n::text, 4, '0');
    IF NOT EXISTS(SELECT 1 FROM public.ess_logins WHERE login_id = candidate) THEN
      INSERT INTO public.ess_logins(login_id, organization_id) VALUES (candidate, p_org);
      RETURN candidate;
    END IF;
  END LOOP;
  RAISE EXCEPTION 'No employee login ids are available';
END $$;

CREATE FUNCTION public.release_ess_login(p_login_id text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  DELETE FROM public.ess_logins WHERE login_id = p_login_id AND user_id IS NULL
$$;

CREATE FUNCTION public.provision_ess_employee(
  p_login_id text, p_user_id uuid, p_org uuid, p_actor uuid,
  p_role public.ess_role, p_dept text, p_job text, p_location text,
  p_manager uuid, p_default_access boolean
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT EXISTS(SELECT 1 FROM public.ess_logins WHERE login_id = p_login_id AND user_id IS NULL) THEN
    RAISE EXCEPTION 'Login id is not reserved';
  END IF;
  IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id = p_user_id) THEN RAISE EXCEPTION 'Account not found'; END IF;
  IF EXISTS(SELECT 1 FROM public.memberships WHERE organization_id = p_org AND employee_code = p_login_id) THEN
    RAISE EXCEPTION 'Employee code already exists';
  END IF;
  IF p_manager IS NOT NULL AND NOT EXISTS(
    SELECT 1 FROM public.user_roles r JOIN public.memberships m ON m.organization_id = r.organization_id AND m.user_id = r.user_id
    WHERE r.organization_id = p_org AND r.user_id = p_manager AND r.role = 'manager' AND m.active
  ) THEN RAISE EXCEPTION 'Choose an active manager from this company'; END IF;
  UPDATE public.ess_logins SET user_id = p_user_id WHERE login_id = p_login_id;
  INSERT INTO public.memberships(organization_id,user_id,employee_code,department,designation,branch,manager_id,must_change_password)
    VALUES (p_org, p_user_id, p_login_id, left(coalesce(p_dept,''),200), left(coalesce(p_job,''),200), left(coalesce(p_location,''),200), p_manager, true);
  INSERT INTO public.user_roles(organization_id,user_id,role) VALUES (p_org, p_user_id, p_role);
  IF p_default_access THEN
    INSERT INTO public.employee_access(organization_id,user_id,feature,enabled)
      SELECT p_org, p_user_id, key, true FROM public.feature_catalog WHERE NOT manager_only
      ON CONFLICT(organization_id,user_id,feature) DO UPDATE SET enabled = true;
  END IF;
  INSERT INTO public.access_audit(organization_id,actor_id,employee_id,action,before_rights,after_rights,reason)
    VALUES (p_org, p_actor, p_user_id, 'employee_created', '{}'::jsonb,
      jsonb_build_object('login_id', p_login_id, 'role', p_role::text, 'default_access', p_default_access), '');
END $$;

CREATE FUNCTION public.claim_ess_owner(p_user_id uuid, p_login_id text, p_company_name text, p_company_code text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE org uuid;
BEGIN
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
END $$;

CREATE FUNCTION public.reset_ess_employee_password(p_org uuid, p_target uuid, p_actor uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT EXISTS(SELECT 1 FROM public.memberships WHERE organization_id = p_org AND user_id = p_target) THEN RAISE EXCEPTION 'Unknown employee'; END IF;
  UPDATE public.memberships SET must_change_password = true WHERE organization_id = p_org AND user_id = p_target;
  INSERT INTO public.access_audit(organization_id,actor_id,employee_id,action,before_rights,after_rights,reason)
    VALUES(p_org, p_actor, p_target, 'password_reset', '{}'::jsonb, '{"must_change_password": true}'::jsonb, '');
END $$;

REVOKE ALL ON FUNCTION public.ess_owner_exists() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ess_owner_exists() TO anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.reserve_ess_login(uuid,text), public.release_ess_login(text),
  public.provision_ess_employee(text,uuid,uuid,uuid,public.ess_role,text,text,text,uuid,boolean),
  public.claim_ess_owner(uuid,text,text,text), public.reset_ess_employee_password(uuid,uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reserve_ess_login(uuid,text), public.release_ess_login(text),
  public.provision_ess_employee(text,uuid,uuid,uuid,public.ess_role,text,text,text,uuid,boolean),
  public.claim_ess_owner(uuid,text,text,text), public.reset_ess_employee_password(uuid,uuid,uuid) TO service_role;