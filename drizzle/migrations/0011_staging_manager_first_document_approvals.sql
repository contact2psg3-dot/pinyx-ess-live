-- Draft staging only: adapts Pinyx Payroll 0079/0080 (manager-first document approvals) onto the isolated staging schema.
ALTER TABLE public.ess_requests ADD COLUMN IF NOT EXISTS domain_effect jsonb;
ALTER TABLE public.ess_decision_events ADD COLUMN IF NOT EXISTS action text;
ALTER TABLE public.ess_approver_assignments ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE public.ess_requests DROP CONSTRAINT IF EXISTS ess_requests_workflow_check;
ALTER TABLE public.ess_requests ADD CONSTRAINT ess_requests_workflow_check CHECK (workflow_version IN (0,1,2) AND (workflow_version<>2 OR stage IN ('Manager','HR_ADMIN_3')));
CREATE OR REPLACE FUNCTION public.ess_workflow_prepare() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $p$
BEGIN
 IF TG_OP='INSERT' THEN
  IF coalesce(current_setting('pinyx.ess_action',true),'')=NEW.id::text THEN RETURN NEW; END IF;
  IF NEW.workflow_version=0 AND public.my_employee_id() IS NULL AND public.can_edit_client(NEW.client_id) THEN RETURN NEW; END IF;
  RAISE EXCEPTION 'Use the request workflow';
 END IF;
 IF NEW.workflow_version IS DISTINCT FROM OLD.workflow_version THEN RAISE EXCEPTION 'Workflow cannot change'; END IF;
 IF OLD.workflow_version IN (1,2) AND coalesce(current_setting('pinyx.ess_action',true),'')<>OLD.id::text THEN RAISE EXCEPTION 'Use the request decision method'; END IF;
 RETURN NEW;
END $p$;
DROP TRIGGER request_decision_guard ON public.ess_requests;
CREATE TRIGGER request_decision_guard BEFORE INSERT OR UPDATE ON public.ess_requests FOR EACH ROW WHEN (NEW.workflow_version = 0) EXECUTE FUNCTION public.guard_ess_request_decision();

CREATE OR REPLACE FUNCTION public.ess_member_of(p_client uuid, p_user uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT p_user IS NOT NULL AND (
  EXISTS (SELECT 1 FROM public.client_access c WHERE c.client_id=p_client AND c.user_id=p_user AND c.can_edit)
  OR EXISTS (SELECT 1 FROM public.employee_logins l JOIN public.employees e ON e.id=l.employee_id
             WHERE l.user_id=p_user AND l.client_id=p_client AND e.client_id=p_client AND e.status='Active' AND NOT l.must_change_password)
  OR public.has_role(p_user,'owner'))
$$;
CREATE OR REPLACE FUNCTION public.ess_hr_eligible(p_client uuid, p_user uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT EXISTS (SELECT 1 FROM public.ess_approver_assignments a WHERE a.client_id=p_client AND a.user_id=p_user AND a.role='HR_ADMIN_3' AND a.active)
  AND public.ess_member_of(p_client,p_user)
$$;
CREATE OR REPLACE FUNCTION public.ess_hr_reviewer(p_client uuid, p_employee uuid) RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT a.user_id FROM public.ess_approver_assignments a
 WHERE a.client_id=p_client AND a.role='HR_ADMIN_3' AND a.active AND public.ess_member_of(p_client,a.user_id)
   AND NOT EXISTS (SELECT 1 FROM public.employee_logins l WHERE l.user_id=a.user_id AND l.employee_id=p_employee)
 ORDER BY a.created_at, a.user_id LIMIT 1
$$;
CREATE OR REPLACE FUNCTION public.ess_manager_user(p_employee uuid) RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT l.user_id FROM public.employees e
 JOIN public.employees m ON m.id=e.manager_employee_id AND m.client_id=e.client_id AND m.status='Active' AND m.id<>e.id
 JOIN public.employee_logins l ON l.employee_id=m.id AND l.client_id=m.client_id AND NOT l.must_change_password
 WHERE e.id=p_employee ORDER BY l.user_id LIMIT 1
$$;
CREATE OR REPLACE FUNCTION public.ess_v2_can_decide(p_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT EXISTS (SELECT 1 FROM public.ess_requests r WHERE r.id=p_id AND r.workflow_version=2 AND r.status='Pending' AND auth.uid() IS NOT NULL
  AND r.employee_id IS DISTINCT FROM public.my_employee_id()
  AND NOT EXISTS (SELECT 1 FROM public.employee_logins l WHERE l.user_id=auth.uid() AND l.employee_id=r.employee_id)
  AND ((r.stage='Manager' AND public.ess_manager_user(r.employee_id)=auth.uid())
    OR (r.stage='HR_ADMIN_3' AND public.ess_hr_eligible(r.client_id,auth.uid())
        AND (r.current_approver=auth.uid() OR (NOT public.ess_hr_eligible(r.client_id,r.current_approver) AND public.ess_hr_reviewer(r.client_id,r.employee_id)=auth.uid())))))
$$;
CREATE OR REPLACE FUNCTION public.ess_v2_can_read(p_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT EXISTS (SELECT 1 FROM public.ess_requests r WHERE r.id=p_id AND r.workflow_version=2 AND auth.uid() IS NOT NULL AND (
  r.employee_id=public.my_employee_id()
  OR public.ess_v2_can_decide(r.id)
  OR r.decided_by=auth.uid()
  OR (r.submitted_manager IS NOT NULL AND r.submitted_manager=public.my_employee_id())
  OR (public.my_employee_id() IS NULL AND public.can_view_client(r.client_id))))
$$;
CREATE OR REPLACE FUNCTION public.ess_v2_file_access(p_name text, p_write boolean DEFAULT false) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE parts text[]; r public.ess_requests; u constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
BEGIN
 parts:=string_to_array(p_name,'/');
 IF coalesce(array_length(parts,1),0)<>4 OR parts[1] !~ u OR parts[2] !~ u OR parts[3] !~ u
    OR parts[4] !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-[A-Za-z0-9._-]{1,150}\.(pdf|jpe?g|png|docx)$' THEN RETURN false; END IF;
 SELECT * INTO r FROM public.ess_requests WHERE id=parts[3]::uuid AND client_id=parts[1]::uuid AND employee_id=parts[2]::uuid AND workflow_version=2;
 IF r.id IS NULL OR auth.uid() IS NULL THEN RETURN false; END IF;
 IF p_write THEN RETURN r.employee_id=public.my_employee_id() AND r.status='Pending' AND r.stage='Manager' AND r.revision=0; END IF;
 RETURN r.employee_id=public.my_employee_id()
  OR public.ess_v2_can_decide(r.id)
  OR (r.status<>'Pending' AND r.stage='HR_ADMIN_3' AND r.decided_by=auth.uid());
END $$;
CREATE OR REPLACE FUNCTION public.ess_joining_items() RETURNS text[] LANGUAGE sql IMMUTABLE AS $$
 SELECT ARRAY['Aadhaar','PAN Card','Bank Proof','Photo','Education Cert.','Experience / Relieving (prev.)','PF Form 11 (Declaration)','ESIC Declaration (Form 1)','EPF Nomination (Form 2)','Gratuity Nomination (Form F)','Appointment Letter Signed','Background Verification',
  'Offer Signed','Joining Kit / Form','PAN','Edu / Exp Docs','Form 11','UAN Linked','ESIC IP','Nomination (F2/F)','Appointment Ltr','Induction / Policy']
$$;
CREATE OR REPLACE FUNCTION public.ess_offboarding_items() RETURNS text[] LANGUAGE sql IMMUTABLE AS $$
 SELECT ARRAY['Resignation Accepted','Handover','Asset / NOC','F&F Done','PF/ESIC Exit','Relieving / Exp Ltr','Exit Interview']
$$;
CREATE OR REPLACE FUNCTION public.ess_is_date(p text) RETURNS boolean LANGUAGE plpgsql IMMUTABLE AS $$
BEGIN
 IF p IS NULL OR p !~ '^\d{4}-\d{2}-\d{2}$' THEN RETURN false; END IF;
 RETURN to_char(p::date,'YYYY-MM-DD')=p;
EXCEPTION WHEN others THEN RETURN false;
END $$;
CREATE OR REPLACE FUNCTION public.ess_is_amount(p jsonb, p_positive boolean DEFAULT false) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
 SELECT p IS NOT NULL AND jsonb_typeof(p)='number' AND (p::text)::numeric >= 0 AND (p::text)::numeric <= 1000000000 AND (NOT p_positive OR (p::text)::numeric > 0)
$$;
CREATE OR REPLACE FUNCTION public.ess_v2_validate(p_kind text, p jsonb, e public.employees) RETURNS void LANGUAGE plpgsql STABLE SET search_path=public AS $$
DECLARE today date := (now() AT TIME ZONE 'Asia/Kolkata')::date; k text; d date;
BEGIN
 IF p IS NULL OR jsonb_typeof(p)<>'object' OR octet_length(p::text)>65536 THEN RAISE EXCEPTION 'Invalid request fields'; END IF;
 IF p_kind IN ('onboarding','hr_document','resignation','exit','reimbursement') AND trim(coalesce(p->>'reason',p->>'note',''))='' THEN RAISE EXCEPTION 'Reason required'; END IF;
 IF p_kind='onboarding' THEN
  IF jsonb_typeof(p->'checklist') IS DISTINCT FROM 'object' OR p->'checklist'='{}'::jsonb THEN RAISE EXCEPTION 'Invalid checklist'; END IF;
  FOR k IN SELECT jsonb_object_keys(p->'checklist') LOOP
   IF NOT (k = ANY(public.ess_joining_items())) OR jsonb_typeof((p->'checklist')->k)<>'string' OR ((p->'checklist')->>k) NOT IN ('Y','N','NA') THEN RAISE EXCEPTION 'Invalid checklist'; END IF;
  END LOOP;
 ELSIF p_kind='hr_document' THEN
  IF trim(coalesce(p->>'document_type',''))='' OR length(p->>'document_type')>100 THEN RAISE EXCEPTION 'Document type required'; END IF;
 ELSIF p_kind='it_declaration' THEN
  RAISE EXCEPTION 'Invalid tax declaration';
 ELSIF p_kind IN ('resignation','exit') THEN
  IF NOT public.ess_is_date(p->>'exit_date') THEN RAISE EXCEPTION 'Valid exit date required'; END IF;
  d := (p->>'exit_date')::date;
  IF (e.doj IS NOT NULL AND d < e.doj) OR d > today + 366 OR (p_kind='resignation' AND d < today) THEN RAISE EXCEPTION 'Valid exit date required'; END IF;
  IF p ? 'document_type' AND (jsonb_typeof(p->'document_type')<>'string' OR length(p->>'document_type')>100) THEN RAISE EXCEPTION 'Invalid request fields'; END IF;
  IF e.status='Exited' THEN RAISE EXCEPTION 'Employee has already left'; END IF;
 ELSIF p_kind IN ('reimbursement','travel') THEN
  IF NOT public.ess_is_date(p->>'date') OR NOT public.ess_is_amount(p->'amount',true) THEN RAISE EXCEPTION 'Claim date, amount and reason required'; END IF;
  IF p_kind='travel' AND (trim(coalesce(p->>'destination',''))='' OR trim(coalesce(p->>'reason',''))='') THEN RAISE EXCEPTION 'Travel destination required'; END IF;
 ELSE RAISE EXCEPTION 'Invalid request fields';
 END IF;
END $$;
CREATE OR REPLACE FUNCTION public.ess_v2_row(r public.ess_requests) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT jsonb_build_object('id',r.id,'client_id',r.client_id,'employee_id',r.employee_id,'employee_name',e.name,'emp_code',e.emp_code,'kind',r.kind,'payload',r.payload,
  'status',r.status,'stage',r.stage,'current_approver',r.current_approver,'revision',r.revision,'workflow_version',r.workflow_version,
  'is_own',r.employee_id IS NOT DISTINCT FROM public.my_employee_id(),'can_decide',public.ess_v2_can_decide(r.id),'decision_note',r.decision_note,
  'created_at',r.created_at,'decided_at',r.decided_at)
 FROM public.employees e WHERE e.id=r.employee_id
$$;
CREATE OR REPLACE FUNCTION public.ess_workflow_capabilities() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT '{"version":2,"active":true}'::jsonb $$;
CREATE OR REPLACE FUNCTION public.ess_v2_apply(r public.ess_requests) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE p jsonb := r.payload; doc text := trim(coalesce(r.payload->>'document_type','')); item text; e public.employees;
BEGIN
 SELECT * INTO e FROM public.employees WHERE id=r.employee_id AND client_id=r.client_id FOR UPDATE;
 IF e.id IS NULL THEN RAISE EXCEPTION 'Employee record not found'; END IF;
 IF r.kind='onboarding' THEN
  PERFORM public.ess_v2_validate(r.kind,p,e);
  UPDATE public.employees SET hr_checklist=coalesce(hr_checklist,'{}'::jsonb)||(p->'checklist') WHERE id=e.id AND client_id=r.client_id;
  RETURN jsonb_build_object('table','employees','hr_checklist',p->'checklist');
 ELSIF r.kind='hr_document' THEN
  IF doc = ANY(public.ess_joining_items() || public.ess_offboarding_items()) THEN
   UPDATE public.employees SET hr_checklist=coalesce(hr_checklist,'{}'::jsonb)||jsonb_build_object(doc,'Y') WHERE id=e.id AND client_id=r.client_id;
   RETURN jsonb_build_object('table','employees','hr_checklist',jsonb_build_object(doc,'Y'));
  END IF;
  RETURN jsonb_build_object('evidence_only',true);
 ELSIF r.kind='resignation' THEN
  UPDATE public.employees SET exit_date=(p->>'exit_date')::date,
    hr_checklist=coalesce(hr_checklist,'{}'::jsonb)||'{"Resignation Accepted":"Y"}'::jsonb
  WHERE id=e.id AND client_id=r.client_id;
  RETURN jsonb_build_object('table','employees','exit_date',p->>'exit_date','hr_checklist','{"Resignation Accepted":"Y"}'::jsonb,'status','unchanged');
 ELSIF r.kind='exit' THEN
  item := CASE WHEN doc = ANY(public.ess_offboarding_items()) THEN doc END;
  UPDATE public.employees SET exit_date=(p->>'exit_date')::date,
    hr_checklist=CASE WHEN item IS NULL THEN hr_checklist ELSE coalesce(hr_checklist,'{}'::jsonb)||jsonb_build_object(item,'Y') END
  WHERE id=e.id AND client_id=r.client_id;
  RETURN jsonb_build_object('table','employees','exit_date',p->>'exit_date','status','unchanged');
 END IF;
 RETURN jsonb_build_object('evidence_only',true);
END $$;
CREATE OR REPLACE FUNCTION public.ess_request_action(p_id uuid, p_revision integer, p_action text, p_note text DEFAULT '', p_receiver uuid DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r public.ess_requests; o public.ess_requests; hr uuid; effect jsonb; note text := trim(coalesce(p_note,''));
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'No request approval access'; END IF;
 SELECT * INTO r FROM public.ess_requests WHERE id=p_id FOR UPDATE;
 IF r.id IS NULL OR r.workflow_version<>2 OR NOT public.ess_v2_can_read(r.id) THEN RAISE EXCEPTION 'Request not found'; END IF;
 IF p_revision IS NULL OR r.revision<>p_revision OR r.status<>'Pending' THEN RAISE EXCEPTION 'Request changed; refresh and try again'; END IF;
 IF p_action IS NULL OR p_action NOT IN ('approve','reject') THEN RAISE EXCEPTION 'Invalid request action'; END IF;
 IF length(note)>2000 THEN RAISE EXCEPTION 'Decision reason too long'; END IF;
 IF p_action='reject' AND note='' THEN RAISE EXCEPTION 'Rejection reason required'; END IF;
 IF r.employee_id=public.my_employee_id() OR EXISTS (SELECT 1 FROM public.employee_logins l WHERE l.user_id=auth.uid() AND l.employee_id=r.employee_id) THEN RAISE EXCEPTION 'Cannot approve your own request'; END IF;
 IF NOT public.ess_v2_can_decide(r.id) THEN RAISE EXCEPTION 'No request approval access'; END IF;
 o := r;
 PERFORM set_config('pinyx.ess_action',r.id::text,true);
 IF p_action='reject' THEN
  UPDATE public.ess_requests SET status='Rejected',revision=revision+1,decision_note=note,decided_by=auth.uid(),decided_at=now(),current_approver=NULL WHERE id=r.id RETURNING * INTO r;
 ELSIF r.stage='Manager' THEN
  hr := public.ess_hr_reviewer(r.client_id,r.employee_id);
  IF hr IS NULL THEN RAISE EXCEPTION 'No HR/Admin Level 3 reviewer is assigned for this company'; END IF;
  UPDATE public.ess_requests SET stage='HR_ADMIN_3',revision=revision+1,decision_note=note,current_approver=hr WHERE id=r.id RETURNING * INTO r;
 ELSE
  BEGIN
   effect := public.ess_v2_apply(r);
  EXCEPTION WHEN others THEN
   RAISE EXCEPTION 'Final update could not be saved; request is still waiting for HR approval';
  END;
  UPDATE public.ess_requests SET status='Approved',revision=revision+1,decision_note=note,decided_by=auth.uid(),decided_at=now(),current_approver=NULL,domain_effect=effect WHERE id=r.id RETURNING * INTO r;
 END IF;
 INSERT INTO public.ess_decision_events(request_id,client_id,employee_id,previous_status,status,note,actor_id,previous_stage,stage,action,revision)
 VALUES (r.id,r.client_id,r.employee_id,o.status,r.status,note,auth.uid(),o.stage,r.stage,p_action,r.revision);
 PERFORM set_config('pinyx.ess_action','',true);
 RETURN public.ess_v2_row(r);
END $$;
CREATE OR REPLACE FUNCTION public.ess_list_requests(p_client uuid DEFAULT NULL, p_offset integer DEFAULT 0) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT coalesce(jsonb_agg(x.row ORDER BY x.created_at DESC, x.id),'[]'::jsonb) FROM (
  SELECT public.ess_v2_row(r) AS row, r.created_at, r.id FROM public.ess_requests r
  WHERE r.workflow_version=2 AND (p_client IS NULL OR r.client_id=p_client) AND public.ess_v2_can_read(r.id)
  ORDER BY r.created_at DESC, r.id LIMIT 100 OFFSET greatest(0,least(coalesce(p_offset,0),1000000))) x
$$;
CREATE OR REPLACE FUNCTION public.ess_submit_request(p_id uuid, p_kind text, p_payload jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE e public.employees; r public.ess_requests; is_doc boolean; mgr uuid;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Employee access required'; END IF;
 SELECT * INTO e FROM public.employees WHERE id=public.my_employee_id() AND status='Active';
 IF e.id IS NULL THEN RAISE EXCEPTION 'Employee access required'; END IF;
 IF p_id IS NULL THEN RAISE EXCEPTION 'Request ID required'; END IF;
 IF p_kind IS NULL OR p_kind NOT IN ('leave','regularise','reimbursement','travel','it_declaration','overtime','onboarding','hr_document','resignation','exit') THEN RAISE EXCEPTION 'Invalid request fields'; END IF;
 IF p_payload IS NULL OR jsonb_typeof(p_payload)<>'object' OR octet_length(p_payload::text)>65536 THEN RAISE EXCEPTION 'Invalid request fields'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_id::text,0));
 SELECT * INTO r FROM public.ess_requests WHERE id=p_id;
 IF FOUND THEN
  IF r.employee_id<>e.id OR r.kind<>p_kind OR (r.payload - 'days') IS DISTINCT FROM (p_payload - 'days') THEN RAISE EXCEPTION 'Request ID already used'; END IF;
  RETURN public.ess_v2_row(r);
 END IF;
 is_doc := p_kind IN ('onboarding','hr_document','resignation','exit','it_declaration')
   OR (p_kind IN ('reimbursement','travel') AND coalesce(p_payload->'has_document'='true'::jsonb,false));
 PERFORM set_config('pinyx.ess_action',p_id::text,true);
 IF NOT is_doc THEN
  INSERT INTO public.ess_requests(id,client_id,employee_id,kind,payload) VALUES (p_id,e.client_id,e.id,p_kind,p_payload) RETURNING * INTO r;
 ELSE
  PERFORM public.ess_v2_validate(p_kind,p_payload,e);
  IF p_kind IN ('resignation','exit') AND EXISTS (SELECT 1 FROM public.ess_requests x WHERE x.employee_id=e.id AND x.kind IN ('resignation','exit') AND x.status='Pending' AND x.workflow_version=2) THEN RAISE EXCEPTION 'A resignation or exit request is already pending'; END IF;
  mgr := public.ess_manager_user(e.id);
  IF mgr IS NULL THEN RAISE EXCEPTION 'Reporting manager is not assigned or inactive'; END IF;
  INSERT INTO public.ess_requests(id,client_id,employee_id,kind,payload,status,workflow_version,stage,revision,current_approver,submitted_manager)
  VALUES (p_id,e.client_id,e.id,p_kind,p_payload,'Pending',2,'Manager',0,mgr,e.manager_employee_id) RETURNING * INTO r;
 END IF;
 PERFORM set_config('pinyx.ess_action','',true);
 RETURN public.ess_v2_row(r);
END $$;
CREATE POLICY "v2 scoped reads" ON public.ess_requests FOR SELECT TO authenticated USING (workflow_version=2 AND public.ess_v2_can_read(id));
DROP POLICY "workflow history reads" ON public.ess_decision_events;
CREATE POLICY "workflow history reads" ON public.ess_decision_events FOR SELECT TO authenticated USING (CASE WHEN EXISTS (SELECT 1 FROM public.ess_requests r WHERE r.id=request_id AND r.workflow_version=2) THEN public.ess_v2_can_read(request_id) ELSE public.ess_can_read(request_id) END);
CREATE POLICY "ess v2 documents read" ON storage.objects FOR SELECT TO authenticated USING (bucket_id='ess-request-documents' AND public.ess_v2_file_access(name,false));
CREATE POLICY "ess v2 documents upload" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id='ess-request-documents' AND public.ess_v2_file_access(name,true));
REVOKE ALL ON FUNCTION public.ess_member_of(uuid,uuid), public.ess_hr_eligible(uuid,uuid), public.ess_hr_reviewer(uuid,uuid), public.ess_manager_user(uuid), public.ess_v2_can_decide(uuid), public.ess_v2_can_read(uuid), public.ess_v2_file_access(text,boolean), public.ess_v2_validate(text,jsonb,public.employees), public.ess_v2_row(public.ess_requests), public.ess_workflow_capabilities(), public.ess_v2_apply(public.ess_requests), public.ess_request_action(uuid,integer,text,text,uuid), public.ess_list_requests(uuid,integer), public.ess_submit_request(uuid,text,jsonb), public.ess_workflow_prepare() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ess_v2_can_decide(uuid), public.ess_v2_can_read(uuid), public.ess_v2_file_access(text,boolean), public.ess_workflow_capabilities(), public.ess_request_action(uuid,integer,text,text,uuid), public.ess_list_requests(uuid,integer), public.ess_submit_request(uuid,text,jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.ess_member_of(uuid,uuid), public.ess_hr_eligible(uuid,uuid), public.ess_hr_reviewer(uuid,uuid), public.ess_manager_user(uuid), public.ess_v2_validate(text,jsonb,public.employees), public.ess_v2_row(public.ess_requests), public.ess_v2_apply(public.ess_requests), public.ess_v2_can_decide(uuid), public.ess_v2_can_read(uuid), public.ess_v2_file_access(text,boolean) TO service_role;