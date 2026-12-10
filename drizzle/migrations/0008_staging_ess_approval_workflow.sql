CREATE TABLE public.ess_approver_assignments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), client_id uuid NOT NULL REFERENCES public.clients(id),
 user_id uuid NOT NULL, role text NOT NULL CHECK(role IN ('HR_ADMIN_3','ACCOUNTS')),
 active boolean NOT NULL DEFAULT true, UNIQUE(client_id,user_id,role)
);
GRANT SELECT,INSERT,UPDATE,DELETE ON public.ess_approver_assignments TO authenticated;
GRANT ALL ON public.ess_approver_assignments TO service_role;
ALTER TABLE public.ess_approver_assignments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "company editors manage approval assignments" ON public.ess_approver_assignments FOR ALL TO authenticated USING(public.can_edit_client(client_id) AND public.my_employee_id() IS NULL) WITH CHECK(public.can_edit_client(client_id) AND public.my_employee_id() IS NULL);
CREATE POLICY "approvers read own assignments" ON public.ess_approver_assignments FOR SELECT TO authenticated USING(user_id=auth.uid());
CREATE FUNCTION public.ess_eligible_approver(p_client uuid,p_user uuid,p_role text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT EXISTS(SELECT 1 FROM public.ess_approver_assignments a WHERE a.client_id=p_client AND a.user_id=p_user AND a.role=p_role AND a.active AND (
 EXISTS(SELECT 1 FROM public.client_access c WHERE c.client_id=p_client AND c.user_id=p_user AND c.can_edit)
 OR EXISTS(SELECT 1 FROM public.employee_logins l JOIN public.employees e ON e.id=l.employee_id WHERE l.user_id=p_user AND l.client_id=p_client AND e.client_id=p_client AND e.status='Active' AND NOT l.must_change_password)
 OR public.has_role(p_user,'owner')))
$$;
CREATE FUNCTION public.guard_ess_approver_assignment() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
 BEGIN
 IF NOT public.can_edit_client(NEW.client_id) OR public.my_employee_id() IS NOT NULL THEN RAISE EXCEPTION 'No approver assignment access'; END IF;
 IF NOT (EXISTS(SELECT 1 FROM public.client_access WHERE client_id=NEW.client_id AND user_id=NEW.user_id AND can_edit) OR EXISTS(SELECT 1 FROM public.employee_logins l JOIN public.employees e ON e.id=l.employee_id WHERE l.client_id=NEW.client_id AND e.client_id=NEW.client_id AND l.user_id=NEW.user_id AND e.status='Active' AND NOT l.must_change_password) OR public.has_role(NEW.user_id,'owner')) THEN RAISE EXCEPTION 'Approver must belong to this company'; END IF;
 RETURN NEW; END $$;
CREATE TRIGGER ess_assignment_guard BEFORE INSERT OR UPDATE ON public.ess_approver_assignments FOR EACH ROW EXECUTE FUNCTION public.guard_ess_approver_assignment();
CREATE FUNCTION public.ess_manager(p_employee uuid) RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT e.manager_employee_id FROM public.employees e JOIN public.employees m ON m.id=e.manager_employee_id AND m.client_id=e.client_id AND m.status='Active' WHERE e.id=p_employee
$$;
CREATE FUNCTION public.ess_can_decide(p_request uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT EXISTS(SELECT 1 FROM public.ess_requests r WHERE r.id=p_request AND r.workflow_version=1 AND r.status IN ('Pending','Forwarded') AND r.employee_id IS DISTINCT FROM public.my_employee_id() AND (
 (r.stage='Manager' AND public.ess_manager(r.employee_id)=public.my_employee_id()) OR
 (r.stage='HR_ADMIN_3' AND public.ess_eligible_approver(r.client_id,auth.uid(),'HR_ADMIN_3')) OR
 (r.stage='Final' AND r.current_approver=auth.uid() AND (public.ess_eligible_approver(r.client_id,auth.uid(),'HR_ADMIN_3') OR public.ess_eligible_approver(r.client_id,auth.uid(),'ACCOUNTS')))))
$$;
CREATE FUNCTION public.ess_can_read(p_request uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT EXISTS(SELECT 1 FROM public.ess_requests r WHERE r.id=p_request AND (
 r.employee_id=public.my_employee_id() OR
 (r.workflow_version=0 AND (public.can_view_client(r.client_id) OR public.can_manage_employee(r.employee_id))) OR
 (r.workflow_version=1 AND (
 (r.kind IN ('onboarding','hr_document','resignation','exit','it_declaration') AND public.ess_eligible_approver(r.client_id,auth.uid(),'HR_ADMIN_3')) OR
 (r.kind NOT IN ('onboarding','hr_document','resignation','exit','it_declaration') AND (public.ess_manager(r.employee_id)=public.my_employee_id() OR (r.current_approver=auth.uid() AND (public.ess_eligible_approver(r.client_id,auth.uid(),'ACCOUNTS') OR public.ess_eligible_approver(r.client_id,auth.uid(),'HR_ADMIN_3'))) OR (public.can_edit_client(r.client_id) AND public.my_employee_id() IS NULL AND r.stage='AssignmentRequired')))
 ))))
$$;
CREATE POLICY "scoped workflow reads" ON public.ess_requests FOR SELECT TO authenticated USING(public.ess_can_read(id));
CREATE POLICY "employee workflow submission" ON public.ess_requests FOR INSERT TO authenticated WITH CHECK((employee_id=public.my_employee_id() AND status='Pending' AND decided_by IS NULL) OR (workflow_version=0 AND public.can_edit_client(client_id)));
CREATE POLICY "legacy workflow decisions" ON public.ess_requests FOR UPDATE TO authenticated USING(workflow_version=0 AND (public.can_edit_client(client_id) OR public.can_manage_employee(employee_id))) WITH CHECK(workflow_version=0 AND (public.can_edit_client(client_id) OR public.can_manage_employee(employee_id)));
CREATE POLICY "legacy pending withdrawal" ON public.ess_requests FOR DELETE TO authenticated USING(workflow_version=0 AND status='Pending' AND (employee_id=public.my_employee_id() OR public.can_edit_client(client_id)));
CREATE POLICY "workflow history reads" ON public.ess_decision_events FOR SELECT TO authenticated USING(public.ess_can_read(request_id));
CREATE FUNCTION public.ess_workflow_prepare() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE e public.employees; m uuid;
BEGIN
 IF TG_OP='INSERT' THEN
 SELECT * INTO e FROM public.employees WHERE id=NEW.employee_id;
 IF e.id IS DISTINCT FROM public.my_employee_id() AND public.can_edit_client(e.client_id) AND NEW.workflow_version=0 THEN RETURN NEW; END IF;
 IF e.id IS NULL OR e.id IS DISTINCT FROM public.my_employee_id() OR e.status<>'Active' THEN RAISE EXCEPTION 'Employee access required'; END IF;
 NEW.client_id:=e.client_id; NEW.workflow_version:=1; NEW.revision:=0; NEW.status:='Pending'; NEW.current_approver:=NULL; NEW.decided_by:=NULL; NEW.decided_at:=NULL; NEW.decision_note:='';
 m:=public.ess_manager(e.id); NEW.submitted_manager:=m;
 IF NEW.kind IN ('onboarding','hr_document','resignation','exit','it_declaration') THEN NEW.stage:='HR_ADMIN_3';
 ELSE NEW.stage:=CASE WHEN m IS NULL THEN 'AssignmentRequired' ELSE 'Manager' END; END IF;
 IF NEW.payload IS NULL OR jsonb_typeof(NEW.payload)<>'object' OR octet_length(NEW.payload::text)>65536 THEN RAISE EXCEPTION 'Invalid request fields'; END IF;
 IF NEW.kind IN ('onboarding','hr_document','resignation','exit') AND trim(coalesce(NEW.payload->>'reason',''))='' THEN RAISE EXCEPTION 'Reason required'; END IF;
 IF NEW.kind='hr_document' AND trim(coalesce(NEW.payload->>'document_type',''))='' THEN RAISE EXCEPTION 'Document type required'; END IF;
 IF NEW.kind IN ('resignation','exit') THEN
 IF (NEW.payload->>'exit_date')::date IS NULL OR (e.doj IS NOT NULL AND (NEW.payload->>'exit_date')::date<e.doj) THEN RAISE EXCEPTION 'Valid exit date required'; END IF;
 END IF;
 IF NEW.kind='onboarding' THEN
 IF jsonb_typeof(NEW.payload->'checklist') IS DISTINCT FROM 'object' OR EXISTS(SELECT 1 FROM jsonb_each_text(NEW.payload->'checklist') x WHERE x.value NOT IN ('Y','N','NA') OR x.key NOT IN ('Aadhaar','PAN Card','Bank Proof','Photo','Education Cert.','Experience / Relieving (prev.)','PF Form 11 (Declaration)','ESIC Declaration (Form 1)','EPF Nomination (Form 2)','Gratuity Nomination (Form F)','Appointment Letter Signed','Background Verification')) THEN RAISE EXCEPTION 'Invalid checklist'; END IF;
 END IF;
 IF NEW.kind='overtime' AND (coalesce((NEW.payload->>'hours')::numeric,0) NOT BETWEEN 0.5 AND 16 OR (NEW.payload->>'date')::date IS NULL OR trim(coalesce(NEW.payload->>'reason',''))='') THEN RAISE EXCEPTION 'Valid overtime date, hours and reason required'; END IF;
 IF NEW.kind='travel' AND trim(coalesce(NEW.payload->>'destination',''))='' THEN RAISE EXCEPTION 'Travel destination required'; END IF;
 IF NEW.kind IN ('reimbursement','travel') AND (coalesce((NEW.payload->>'amount')::numeric,0)<=0 OR trim(coalesce(NEW.payload->>'reason',NEW.payload->>'note',''))='' OR (NEW.payload->>'date')::date IS NULL) THEN RAISE EXCEPTION 'Claim date, amount and reason required'; END IF;
 ELSE
 IF OLD.workflow_version=1 AND current_setting('pinyx.ess_action',true) IS DISTINCT FROM OLD.id::text THEN RAISE EXCEPTION 'Use the request decision method'; END IF;
 IF NEW.workflow_version IS DISTINCT FROM OLD.workflow_version THEN RAISE EXCEPTION 'Workflow cannot change'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER aac_ess_workflow_prepare BEFORE INSERT OR UPDATE ON public.ess_requests FOR EACH ROW EXECUTE FUNCTION public.ess_workflow_prepare();
CREATE OR REPLACE FUNCTION public.guard_ess_request_decision()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE d date; until_day date; code text; wcode text; legacy text; is_owner boolean; half boolean;
BEGIN
 IF NEW.workflow_version=1 THEN
  IF TG_OP='INSERT' THEN
   NULL;
  ELSE
   IF NEW.payload IS DISTINCT FROM OLD.payload OR NEW.employee_id<>OLD.employee_id OR NEW.client_id<>OLD.client_id OR NEW.kind<>OLD.kind THEN RAISE EXCEPTION 'Requested details cannot change during approval'; END IF;
   IF NOT public.ess_can_decide(OLD.id) AND NOT (OLD.stage='AssignmentRequired' AND NEW.stage='Manager' AND public.can_edit_client(OLD.client_id) AND public.my_employee_id() IS NULL) THEN RAISE EXCEPTION 'No request approval access'; END IF;
   IF NEW.revision<>OLD.revision+1 THEN RAISE EXCEPTION 'Request changed; refresh and try again'; END IF;
   IF NEW.status='Approved' AND NEW.kind IN ('leave','regularise') THEN
    NULL;
   ELSE
    NEW.decided_by:=auth.uid(); NEW.decided_at:=now();
    IF NEW.status='Approved' AND NEW.kind='onboarding' THEN UPDATE public.employees SET hr_checklist=coalesce(hr_checklist,'{}'::jsonb)||(NEW.payload->'checklist') WHERE id=NEW.employee_id AND client_id=NEW.client_id; END IF;
    IF NEW.status='Approved' AND NEW.kind IN ('resignation','exit') THEN UPDATE public.employees SET exit_date=(NEW.payload->>'exit_date')::date,status='Left' WHERE id=NEW.employee_id AND client_id=NEW.client_id; END IF;
    INSERT INTO public.ess_decision_events(request_id,client_id,employee_id,previous_status,status,note,actor_id,previous_stage,stage,revision) VALUES(NEW.id,NEW.client_id,NEW.employee_id,OLD.status,NEW.status,NEW.decision_note,auth.uid(),OLD.stage,NEW.stage,NEW.revision);
    RETURN NEW;
   END IF;
  END IF;
 END IF;
 is_owner:=public.has_role(auth.uid(),'owner');
 IF TG_OP='UPDATE' AND OLD.status<>'Pending' AND NOT (is_owner AND OLD.status='Rejected' AND NEW.status='Approved' AND trim(NEW.decision_note)<>'') THEN RAISE EXCEPTION 'Only owner can override a rejection, with a reason'; END IF;
 IF TG_OP='INSERT' AND NEW.status<>'Pending' THEN RAISE EXCEPTION 'New requests must be pending'; END IF;
 IF TG_OP='UPDATE' AND NEW.payload<>OLD.payload THEN RAISE EXCEPTION 'Requested details cannot change during approval'; END IF;
 half:=coalesce((NEW.payload->>'half_day')::boolean,false);
 IF NEW.kind='regularise' THEN
 d:=(NEW.payload->>'day')::date; code:=NEW.payload->>'status'; wcode:=code; legacy:=code;
 IF d IS NULL OR code NOT IN ('P','HD','WO') OR trim(coalesce(NEW.payload->>'reason',''))='' THEN RAISE EXCEPTION 'Correction date, status and reason required'; END IF;
 ELSIF NEW.kind='leave' THEN
 d:=(NEW.payload->>'from')::date; until_day:=(NEW.payload->>'to')::date; code:=NEW.payload->>'kind';
 IF d IS NULL OR until_day IS NULL OR until_day<d OR until_day-d>61 OR code NOT IN ('CL','SL','EL','CO') OR trim(coalesce(NEW.payload->>'reason',''))='' THEN RAISE EXCEPTION 'Valid leave dates, type and reason required (maximum 62 days)'; END IF;
 IF half AND (until_day<>d OR code='CO') THEN RAISE EXCEPTION 'Half-day leave must be a single CL, SL or EL day'; END IF;
 wcode:=CASE WHEN half THEN 'H'||code ELSE code END;
 legacy:=CASE WHEN half THEN 'HD' WHEN code='CO' THEN 'P' ELSE code END;
 ELSIF NEW.kind='reimbursement' AND coalesce((NEW.payload->>'amount')::numeric,0)<=0 THEN RAISE EXCEPTION 'Claim amount must be positive'; END IF;
 IF TG_OP='UPDATE' AND NEW.status<>OLD.status THEN
 IF NOT (is_owner OR public.can_manage_employee(OLD.employee_id) OR public.can_edit_client(OLD.client_id)) THEN RAISE EXCEPTION 'No request approval access'; END IF;
 IF public.my_employee_id()=OLD.employee_id AND NOT is_owner THEN RAISE EXCEPTION 'Cannot approve your own request'; END IF;
 NEW.decided_by:=auth.uid(); NEW.decided_at:=now();
 IF NEW.status='Approved' AND NEW.kind IN ('leave','regularise') THEN
 IF NEW.kind='regularise' THEN until_day:=d; END IF;
 INSERT INTO public.daily_attendance(client_id,employee_id,day,status,workbook_status,in_time,out_time)
 SELECT NEW.client_id,NEW.employee_id,x::date,legacy,wcode,CASE WHEN NEW.kind='regularise' THEN nullif(NEW.payload->>'in_time','') END,CASE WHEN NEW.kind='regularise' THEN nullif(NEW.payload->>'out_time','') END
 FROM generate_series(d,until_day,interval '1 day') x
 WHERE NEW.kind='regularise' OR NOT EXISTS (SELECT 1 FROM public.daily_attendance m WHERE m.employee_id=NEW.employee_id AND m.day=x::date AND coalesce(m.workbook_status,m.status) IN ('WO','HO','H'))
 ON CONFLICT(employee_id,day) DO UPDATE SET status=EXCLUDED.status,workbook_status=EXCLUDED.workbook_status,in_time=EXCLUDED.in_time,out_time=EXCLUDED.out_time;
 END IF;
 INSERT INTO public.ess_decision_events(request_id,client_id,employee_id,previous_status,status,note,actor_id,previous_stage,stage,revision) VALUES(NEW.id,NEW.client_id,NEW.employee_id,OLD.status,NEW.status,NEW.decision_note,auth.uid(),OLD.stage,NEW.stage,NEW.revision);
 END IF;
 RETURN NEW;
END $function$;
CREATE TRIGGER request_decision_guard BEFORE INSERT OR UPDATE ON public.ess_requests FOR EACH ROW EXECUTE FUNCTION public.guard_ess_request_decision();
CREATE FUNCTION public.ess_workflow_capabilities() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT '{"version":1,"active":true}'::jsonb $$;
CREATE FUNCTION public.ess_submit_request(p_id uuid,p_kind text,p_payload jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE e public.employees; r public.ess_requests;
BEGIN
 SELECT * INTO e FROM public.employees WHERE id=public.my_employee_id() AND status='Active';
 IF e.id IS NULL THEN RAISE EXCEPTION 'Employee access required'; END IF;
 IF p_id IS NULL THEN RAISE EXCEPTION 'Request ID required'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_id::text,0));
 SELECT * INTO r FROM public.ess_requests WHERE id=p_id;
 IF FOUND THEN
 IF r.employee_id<>e.id OR r.kind<>p_kind OR r.payload IS DISTINCT FROM p_payload THEN RAISE EXCEPTION 'Request ID already used'; END IF;
 RETURN to_jsonb(r);
 END IF;
 INSERT INTO public.ess_requests(id,client_id,employee_id,kind,payload) VALUES(p_id,e.client_id,e.id,p_kind,p_payload) RETURNING * INTO r;
 RETURN to_jsonb(r);
END $$;
CREATE FUNCTION public.ess_request_action(p_id uuid,p_revision integer,p_action text,p_note text DEFAULT '',p_receiver uuid DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r public.ess_requests; next_stage text; next_status text;
BEGIN
 SELECT * INTO r FROM public.ess_requests WHERE id=p_id FOR UPDATE;
 IF r.id IS NULL OR NOT public.ess_can_read(r.id) THEN RAISE EXCEPTION 'Request not found'; END IF;
 IF r.workflow_version<>1 THEN RAISE EXCEPTION 'Use legacy request decisions'; END IF;
 IF r.revision IS DISTINCT FROM p_revision OR r.status NOT IN ('Pending','Forwarded') THEN RAISE EXCEPTION 'Request changed; refresh and try again'; END IF;
 IF length(coalesce(p_note,''))>2000 THEN RAISE EXCEPTION 'Decision reason too long'; END IF;
 next_stage:=r.stage; next_status:=r.status;
 IF p_action='route' THEN
 IF r.stage<>'AssignmentRequired' OR NOT public.can_edit_client(r.client_id) OR public.my_employee_id() IS NOT NULL OR public.ess_manager(r.employee_id) IS NULL THEN RAISE EXCEPTION 'Assign a reporting manager first'; END IF;
 next_stage:='Manager';
 ELSE
 IF NOT public.ess_can_decide(r.id) THEN RAISE EXCEPTION 'No request approval access'; END IF;
 IF p_action='forward' THEN
 IF r.stage<>'Manager' OR r.kind NOT IN ('reimbursement','travel') THEN RAISE EXCEPTION 'This request cannot be forwarded'; END IF;
 IF p_receiver IS NULL OR NOT (public.ess_eligible_approver(r.client_id,p_receiver,'HR_ADMIN_3') OR public.ess_eligible_approver(r.client_id,p_receiver,'ACCOUNTS')) OR p_receiver=auth.uid() OR EXISTS(SELECT 1 FROM public.employee_logins WHERE user_id=p_receiver AND employee_id=r.employee_id) THEN RAISE EXCEPTION 'Select an authorised company approver'; END IF;
 next_stage:='Final'; next_status:='Forwarded';
 ELSIF p_action IN ('approve','reject') THEN
 IF p_action='approve' AND r.stage='Manager' AND r.kind IN ('reimbursement','travel') THEN RAISE EXCEPTION 'Forward this claim for final approval'; END IF;
 IF p_action='reject' AND trim(coalesce(p_note,''))='' THEN RAISE EXCEPTION 'Rejection reason required'; END IF;
 next_status:=CASE WHEN p_action='approve' THEN 'Approved' ELSE 'Rejected' END;
 ELSE RAISE EXCEPTION 'Invalid request action'; END IF;
 END IF;
 PERFORM set_config('pinyx.ess_action',r.id::text,true);
 UPDATE public.ess_requests SET stage=next_stage,status=next_status,revision=revision+1,current_approver=CASE WHEN p_action='forward' THEN p_receiver ELSE current_approver END,submitted_manager=CASE WHEN p_action='route' THEN public.ess_manager(employee_id) ELSE submitted_manager END,decision_note=coalesce(p_note,'') WHERE id=r.id RETURNING * INTO r;
 PERFORM set_config('pinyx.ess_action','',true);
 RETURN to_jsonb(r);
END $$;
CREATE FUNCTION public.ess_list_requests(p_client uuid DEFAULT NULL,p_offset integer DEFAULT 0) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT coalesce(jsonb_agg(x.row),'[]'::jsonb) FROM (SELECT to_jsonb(r)||jsonb_build_object('is_own',r.employee_id=public.my_employee_id(),'can_decide',public.ess_can_decide(r.id),'employee_name',e.name,'emp_code',e.emp_code) row FROM public.ess_requests r JOIN public.employees e ON e.id=r.employee_id WHERE (p_client IS NULL OR r.client_id=p_client) AND public.ess_can_read(r.id) ORDER BY r.created_at DESC,r.id LIMIT 100 OFFSET greatest(0,least(coalesce(p_offset,0),1000000))) x
$$;
CREATE FUNCTION public.ess_forward_receivers(p_request uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT coalesce(jsonb_agg(x.row),'[]'::jsonb) FROM (SELECT jsonb_build_object('user_id',a.user_id,'role',a.role,'name',coalesce(e.name,c.email,'Company owner')) row FROM public.ess_approver_assignments a JOIN public.ess_requests r ON r.client_id=a.client_id LEFT JOIN public.employee_logins l ON l.user_id=a.user_id AND l.client_id=a.client_id LEFT JOIN public.employees e ON e.id=l.employee_id LEFT JOIN public.client_access c ON c.user_id=a.user_id AND c.client_id=a.client_id WHERE r.id=p_request AND r.stage='Manager' AND r.kind IN ('reimbursement','travel') AND public.ess_can_decide(r.id) AND public.ess_eligible_approver(a.client_id,a.user_id,a.role) AND a.user_id<>auth.uid() AND l.employee_id IS DISTINCT FROM r.employee_id) x
$$;
CREATE FUNCTION public.ess_document_access(p_name text,p_write boolean DEFAULT false) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE parts text[]; r public.ess_requests;
BEGIN
 parts:=string_to_array(p_name,'/'); IF array_length(parts,1)<>4 OR parts[4] IN ('','.','..') THEN RETURN false; END IF;
 BEGIN SELECT * INTO r FROM public.ess_requests WHERE id=parts[3]::uuid AND client_id=parts[1]::uuid AND employee_id=parts[2]::uuid; EXCEPTION WHEN invalid_text_representation THEN RETURN false; END;
 IF r.id IS NULL OR r.workflow_version<>1 THEN RETURN false; END IF;
 IF p_write THEN RETURN r.employee_id=public.my_employee_id() AND r.status='Pending' AND r.revision=0; END IF;
 RETURN public.ess_can_read(r.id);
END $$;
CREATE POLICY "workflow private documents read" ON storage.objects FOR SELECT TO authenticated USING(bucket_id='ess-request-documents' AND public.ess_document_access(name));
CREATE POLICY "workflow private documents upload" ON storage.objects FOR INSERT TO authenticated WITH CHECK(bucket_id='ess-request-documents' AND public.ess_document_access(name,true) AND (metadata->>'mimetype') IN ('application/pdf','image/jpeg','image/png','application/vnd.openxmlformats-officedocument.wordprocessingml.document') AND coalesce((metadata->>'size')::bigint,0) BETWEEN 1 AND 10485760);
REVOKE ALL ON FUNCTION public.ess_eligible_approver(uuid,uuid,text),public.guard_ess_approver_assignment(),public.ess_manager(uuid),public.ess_can_decide(uuid),public.ess_can_read(uuid),public.ess_workflow_prepare(),public.ess_workflow_capabilities(),public.ess_submit_request(uuid,text,jsonb),public.ess_request_action(uuid,integer,text,text,uuid),public.ess_list_requests(uuid,integer),public.ess_forward_receivers(uuid),public.ess_document_access(text,boolean),public.guard_ess_request_decision() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.ess_can_decide(uuid),public.ess_can_read(uuid),public.ess_document_access(text,boolean),public.ess_workflow_capabilities(),public.ess_submit_request(uuid,text,jsonb),public.ess_request_action(uuid,integer,text,text,uuid),public.ess_list_requests(uuid,integer),public.ess_forward_receivers(uuid) TO authenticated;
GRANT ALL ON FUNCTION public.ess_eligible_approver(uuid,uuid,text),public.guard_ess_approver_assignment(),public.ess_manager(uuid),public.ess_can_decide(uuid),public.ess_can_read(uuid),public.ess_workflow_prepare(),public.ess_workflow_capabilities(),public.ess_submit_request(uuid,text,jsonb),public.ess_request_action(uuid,integer,text,text,uuid),public.ess_list_requests(uuid,integer),public.ess_forward_receivers(uuid),public.ess_document_access(text,boolean) TO service_role;