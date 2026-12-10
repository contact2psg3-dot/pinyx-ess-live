REVOKE EXECUTE ON FUNCTION
  public.provision_ess_employee(text, uuid, uuid, uuid, public.ess_role, text, text, text, uuid, boolean),
  public.reserve_ess_login(uuid, text),
  public.release_ess_login(text)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
  public.provision_ess_employee(text, uuid, uuid, uuid, public.ess_role, text, text, text, uuid, boolean),
  public.reserve_ess_login(uuid, text),
  public.release_ess_login(text)
TO service_role;

DO $verify$
DECLARE
  target regprocedure;
BEGIN
  FOREACH target IN ARRAY ARRAY[
    'public.provision_ess_employee(text,uuid,uuid,uuid,public.ess_role,text,text,text,uuid,boolean)'::regprocedure,
    'public.reserve_ess_login(uuid,text)'::regprocedure,
    'public.release_ess_login(text)'::regprocedure
  ] LOOP
    IF has_function_privilege('anon', target, 'EXECUTE')
      OR has_function_privilege('authenticated', target, 'EXECUTE')
      OR NOT has_function_privilege('service_role', target, 'EXECUTE') THEN
      RAISE EXCEPTION 'Unexpected ESS execute permissions for %', target;
    END IF;
  END LOOP;
END;
$verify$;