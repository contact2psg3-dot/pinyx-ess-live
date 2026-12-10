REVOKE EXECUTE ON FUNCTION public.complete_ess_password_change() FROM authenticated;
CREATE FUNCTION public.create_ess_workspace(company_name text, company_code text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE org uuid; BEGIN
IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
IF EXISTS(SELECT 1 FROM public.memberships WHERE user_id=auth.uid()) THEN RAISE EXCEPTION 'An account can create only its first workspace'; END IF;
IF length(trim(company_name))<2 OR company_code !~ '^[A-Z0-9_-]{3,30}$' THEN RAISE EXCEPTION 'Enter a company name and a valid code'; END IF;
INSERT INTO public.organizations(name,code) VALUES(trim(company_name),company_code) RETURNING id INTO org;
INSERT INTO public.memberships(organization_id,user_id,employee_code,must_change_password) VALUES(org,auth.uid(),'OWNER',true);
INSERT INTO public.user_roles(organization_id,user_id,role) VALUES(org,auth.uid(),'owner'); RETURN org; END $$;
REVOKE ALL ON FUNCTION public.create_ess_workspace(text,text) FROM PUBLIC; GRANT EXECUTE ON FUNCTION public.create_ess_workspace(text,text) TO authenticated;
CREATE FUNCTION public.submit_ess_request(org uuid, request_kind text, request_fields jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE request_uuid uuid; required_feature text; start_day date; end_day date; BEGIN
required_feature:=CASE request_kind WHEN 'Leave' THEN 'leave' WHEN 'Attendance' THEN 'attendance' WHEN 'Expense' THEN 'expenses' ELSE NULL END;
IF required_feature IS NULL OR NOT public.ess_feature(org,required_feature) THEN RAISE EXCEPTION 'This feature is restricted'; END IF;
IF length(trim(COALESCE(request_fields->>'reason','')))=0 THEN RAISE EXCEPTION 'A reason is required'; END IF;
IF request_kind='Leave' THEN
start_day:=(request_fields->>'date')::date; end_day:=(request_fields->>'to')::date;
IF start_day IS NULL OR end_day IS NULL OR end_day<start_day OR COALESCE(request_fields->>'type','') NOT IN ('CL','SL','EL') OR (request_fields->>'duration'='Half day' AND start_day<>end_day) THEN RAISE EXCEPTION 'Invalid leave dates or type'; END IF;
END IF;
IF request_kind='Attendance' AND ((request_fields->>'date')::date IS NULL OR COALESCE(request_fields->>'type','') NOT IN ('P','HD','WO')) THEN RAISE EXCEPTION 'A date and P, HD or WO status are required'; END IF;
IF request_kind='Expense' AND COALESCE((request_fields->>'amount')::numeric,0)<=0 THEN RAISE EXCEPTION 'Amount must be greater than zero'; END IF;
INSERT INTO public.employee_requests(organization_id,employee_id,kind,fields) VALUES(org,auth.uid(),request_kind,request_fields) RETURNING id INTO request_uuid;
INSERT INTO public.request_events(request_id,actor_id,status) VALUES(request_uuid,auth.uid(),'Pending'); RETURN request_uuid;
END $$;
CREATE FUNCTION public.decide_ess_request(request_uuid uuid, decision text, reason text DEFAULT '') RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE r public.employee_requests; owner_override boolean; BEGIN
SELECT * INTO r FROM public.employee_requests WHERE id=request_uuid FOR UPDATE;
IF NOT FOUND OR NOT public.ess_member(r.organization_id) THEN RAISE EXCEPTION 'Request unavailable'; END IF;
IF decision='Withdrawn' THEN
IF r.employee_id<>auth.uid() OR r.status<>'Pending' THEN RAISE EXCEPTION 'Only your own pending requests can be withdrawn'; END IF;
ELSE
IF decision NOT IN ('Approved','Rejected') THEN RAISE EXCEPTION 'Invalid decision'; END IF;
owner_override:=public.ess_has_role(r.organization_id,ARRAY['owner']::public.ess_role[]) AND r.status='Rejected' AND decision='Approved' AND length(trim(reason))>0;
IF NOT owner_override AND NOT (r.status='Pending' AND r.employee_id<>auth.uid() AND public.ess_feature(r.organization_id,'approvals') AND EXISTS(SELECT 1 FROM public.memberships WHERE organization_id=r.organization_id AND user_id=r.employee_id AND manager_id=auth.uid())) THEN RAISE EXCEPTION 'Only assigned managers may decide pending requests'; END IF;
IF decision='Rejected' AND length(trim(reason))=0 THEN RAISE EXCEPTION 'A rejection reason is required'; END IF;
END IF;
UPDATE public.employee_requests SET status=decision WHERE id=request_uuid;
INSERT INTO public.request_events(request_id,actor_id,status,note) VALUES(request_uuid,auth.uid(),decision,left(reason,1000)); END $$;
REVOKE ALL ON FUNCTION public.submit_ess_request(uuid,text,jsonb),public.decide_ess_request(uuid,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_ess_request(uuid,text,jsonb),public.decide_ess_request(uuid,text,text) TO authenticated;
CREATE FUNCTION public.acquire_summary_lease(org uuid, week date, event_total integer) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE n integer; BEGIN
INSERT INTO public.weekly_access_summaries(organization_id,week_start,status,lease_until,event_count) VALUES(org,week,'generating',now()+interval '10 minutes',event_total) ON CONFLICT(organization_id,week_start) DO UPDATE SET status='generating',lease_until=now()+interval '10 minutes',event_count=event_total,error_message=NULL WHERE weekly_access_summaries.status<>'generating' OR weekly_access_summaries.lease_until<now(); GET DIAGNOSTICS n=ROW_COUNT; RETURN n=1; END $$;
REVOKE ALL ON FUNCTION public.acquire_summary_lease(uuid,date,integer) FROM PUBLIC; GRANT EXECUTE ON FUNCTION public.acquire_summary_lease(uuid,date,integer) TO service_role;