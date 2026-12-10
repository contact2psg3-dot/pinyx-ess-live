CREATE TABLE public.clients(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, code text UNIQUE, address text, gstin text);
CREATE TABLE public.employees(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), client_id uuid NOT NULL REFERENCES public.clients(id), manager_employee_id uuid REFERENCES public.employees(id), name text NOT NULL, emp_code text NOT NULL, status text NOT NULL DEFAULT 'Active', doj date, exit_date date, hr_checklist jsonb NOT NULL DEFAULT '{}'::jsonb, UNIQUE(client_id, emp_code));
CREATE TABLE public.employee_logins(user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE, employee_id uuid NOT NULL REFERENCES public.employees(id), client_id uuid NOT NULL REFERENCES public.clients(id), login_code text NOT NULL, must_change_password boolean NOT NULL DEFAULT false);
CREATE TABLE public.client_access(user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE, client_id uuid NOT NULL REFERENCES public.clients(id), can_edit boolean NOT NULL DEFAULT false, email text, PRIMARY KEY(user_id, client_id));
CREATE TABLE public.payroll_user_roles(user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE, role text NOT NULL, PRIMARY KEY(user_id, role));
CREATE TABLE public.daily_attendance(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), client_id uuid NOT NULL REFERENCES public.clients(id), employee_id uuid NOT NULL REFERENCES public.employees(id), day date NOT NULL, status text, workbook_status text, in_time text, out_time text, UNIQUE(employee_id, day));
CREATE TABLE public.ess_requests(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), client_id uuid NOT NULL REFERENCES public.clients(id), employee_id uuid NOT NULL REFERENCES public.employees(id), kind text NOT NULL, payload jsonb NOT NULL DEFAULT '{}'::jsonb, status text NOT NULL DEFAULT 'Pending', decision_note text NOT NULL DEFAULT '', decided_by uuid, decided_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), workflow_version integer NOT NULL DEFAULT 0, stage text NOT NULL DEFAULT 'Legacy', revision integer NOT NULL DEFAULT 0, current_approver uuid, submitted_manager uuid,
 CONSTRAINT ess_requests_kind_check CHECK(kind IN ('leave','regularise','reimbursement','travel','it_declaration','overtime','onboarding','hr_document','resignation','exit')),
 CONSTRAINT ess_requests_status_check CHECK(status IN ('Pending','Forwarded','Approved','Rejected')));
CREATE TABLE public.ess_decision_events(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), request_id uuid NOT NULL REFERENCES public.ess_requests(id), client_id uuid, employee_id uuid, previous_status text, status text, note text, actor_id uuid, occurred_at timestamptz NOT NULL DEFAULT now(), previous_stage text, stage text, revision integer);

GRANT SELECT ON public.clients, public.employees, public.employee_logins, public.client_access, public.daily_attendance TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ess_requests TO authenticated;
GRANT SELECT ON public.ess_decision_events TO authenticated;
GRANT ALL ON public.clients, public.employees, public.employee_logins, public.client_access, public.payroll_user_roles, public.daily_attendance, public.ess_requests, public.ess_decision_events TO service_role;
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employee_logins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_access ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payroll_user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ess_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ess_decision_events ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION public.my_employee_id() RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT employee_id FROM public.employee_logins WHERE user_id=auth.uid() AND NOT must_change_password $$;
CREATE FUNCTION public.has_role(p_user uuid, p_role text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT EXISTS(SELECT 1 FROM public.payroll_user_roles WHERE user_id=p_user AND role=p_role) $$;
CREATE FUNCTION public.can_edit_client(p_client uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT EXISTS(SELECT 1 FROM public.client_access WHERE user_id=auth.uid() AND client_id=p_client AND can_edit) OR public.has_role(auth.uid(),'owner') $$;
CREATE FUNCTION public.can_view_client(p_client uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT EXISTS(SELECT 1 FROM public.client_access WHERE user_id=auth.uid() AND client_id=p_client) OR public.has_role(auth.uid(),'owner') $$;
CREATE FUNCTION public.can_manage_employee(p_employee uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT EXISTS(SELECT 1 FROM public.employees WHERE id=p_employee AND manager_employee_id=public.my_employee_id()) $$;
CREATE FUNCTION public.resolve_company_code(p_code text) RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT id FROM public.clients WHERE upper(code)=upper(trim(p_code)) LIMIT 1 $$;

CREATE POLICY "own employee login" ON public.employee_logins FOR SELECT TO authenticated USING(user_id=auth.uid());
CREATE POLICY "own or managed employee" ON public.employees FOR SELECT TO authenticated USING(id=public.my_employee_id() OR manager_employee_id=public.my_employee_id() OR public.can_view_client(client_id));
CREATE POLICY "own company" ON public.clients FOR SELECT TO authenticated USING(id=(SELECT client_id FROM public.employee_logins WHERE user_id=auth.uid()) OR public.can_view_client(id));
CREATE POLICY "own client access" ON public.client_access FOR SELECT TO authenticated USING(user_id=auth.uid());
CREATE POLICY "own or managed attendance" ON public.daily_attendance FOR SELECT TO authenticated USING(employee_id=public.my_employee_id() OR public.can_manage_employee(employee_id) OR public.can_view_client(client_id));

REVOKE ALL ON FUNCTION public.my_employee_id(), public.has_role(uuid,text), public.can_edit_client(uuid), public.can_view_client(uuid), public.can_manage_employee(uuid), public.resolve_company_code(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_employee_id(), public.has_role(uuid,text), public.can_edit_client(uuid), public.can_view_client(uuid), public.can_manage_employee(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.resolve_company_code(text) TO anon, authenticated, service_role;