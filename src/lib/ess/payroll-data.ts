import { requireReportingManager } from "@/lib/payroll-rules";
import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { payroll } from "@/lib/payroll-client";
import { isFinalPayrollRun, PAYROLL_LIVE_REFRESH_MS } from "@/lib/payroll-rules";
import type {
  DailyAttendance,
  Employee,
  EssRequest,
  LeaveOpening,
  MonthlyAttendance,
  PayrollLine,
  PayrollLoan,
  PayrollRun,
  Payslip,
  TaxDocument,
  TeamMember,
} from "@/lib/payroll-types";
import { useEssAuth } from "./auth-context";
import { isStagedWorkflow, isTravelClaim, useWorkflowRequests } from "./workflow";

// Whole-load limit: covers sign-in token checks as well as network calls.
export const PAYROLL_LOAD_LIMIT_MS = 20_000;
export function withLoadLimit<T>(work: Promise<T>, ms = PAYROLL_LOAD_LIMIT_MS): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("Payroll is taking too long to respond. Please try again.")), ms);
  });
  return Promise.race([work, limit]).finally(() => clearTimeout(timer));
}

// A list that needs the employee record must not show "Loading…" forever when that record failed:
// surface the employee error instead, so the screen shows a message.
export function followEmployee<T>(result: UseQueryResult<T>, parentError: Error | null): UseQueryResult<T> {
  if (!parentError || result.data !== undefined) return result;
  return { ...result, isPending: false, isLoading: false, isError: true, status: "error", error: result.error ?? parentError } as UseQueryResult<T>;
}

// Instant module navigation uses cached data; active screens still refresh every 30 seconds and on focus.
const liveRefresh = { staleTime: 5 * 60_000, refetchInterval: PAYROLL_LIVE_REFRESH_MS, refetchOnWindowFocus: "always" } as const;

export function useEmployee() {
  const { user, employeeLogin } = useEssAuth();
  const employeeId = employeeLogin?.employee_id;
  return useQuery({
    queryKey: ["payroll-employee", user?.id, employeeId],
    enabled: Boolean(user && employeeId),
    retry: false, // Home shows a Try again button instead of waiting through retries.
    ...liveRefresh,
    // Keep instant module navigation while the normal 30-second refresh continues in the background.
    staleTime: 5 * 60_000,
    queryFn: () => withLoadLimit(loadEmployee(employeeId!)).catch((cause) => {
      markStep(`failed — ${(cause as { message?: string } | null)?.message || "unknown error"}`.slice(0, 200));
      throw cause;
    }),
  });
}

// Records which Home step is running for the App check report (no personal data).
function markStep(step: string) {
  try { localStorage.setItem("ess-boot", `${new Date().toISOString()} ready; Home: ${step}`); } catch { /* storage unavailable */ }
}

export async function loadEmployee(employeeId: string) {
  try {
    markStep("reading employee details");
    // The validated employee login already provides this ID, avoiding a second employee-ID lookup.
    // Employee details and the optional company name load in parallel to keep module opening fast.
    // Company name is optional: a failure here must not block the whole workspace.
    const [employee, companies] = await Promise.all([
      payroll.from("employees").select("*").eq("id", employeeId).single(),
      Promise.resolve(payroll.rpc("my_client_subscriptions")).then((r) => r, () => ({ data: null, error: null })),
    ]);
    if (employee.error) throw employee.error;
    const record = employee.data as Employee;
    const company = ((companies.data ?? []) as { client_id: string; name: string }[])
      .find((item) => item.client_id === record.client_id);
    markStep("loaded");
    return {
      employee: record,
      company: company ? { id: company.client_id, name: company.name } : null,
    };
  } catch (cause) {
    markStep(`failed — ${(cause as { message?: string } | null)?.message || "unknown error"}`.slice(0, 200));
    throw cause;
  }
}

export function useRequests(enabled = true) {
  const account = useEmployee();
  const employeeId = account.data?.employee.id;
  return followEmployee(useQuery({
    queryKey: ["payroll-requests", employeeId],
    enabled: enabled && Boolean(employeeId),
    ...liveRefresh,
    queryFn: () => withLoadLimit((async () => {
      const result = await payroll
        .from("ess_requests")
        .select("*")
        .eq("employee_id", employeeId!)
        .order("created_at", { ascending: false });
      if (result.error) throw result.error;
      return (result.data ?? []) as EssRequest[];
    })()),
  }), account.error);
}

export function useOwnRequestHistory(enabled = true) {
  const staged = isStagedWorkflow();
  const legacy = useRequests(enabled && !staged);
  const workflow = useWorkflowRequests(enabled);
  return staged ? { ...workflow, data: workflow.data?.filter((row) => row.is_own === true) } : legacy;
}

export function useAttendance() {
  const account = useEmployee();
  const employeeId = account.data?.employee.id;
  return followEmployee(useQuery({
    queryKey: ["payroll-attendance", employeeId],
    enabled: Boolean(employeeId),
    ...liveRefresh,
    queryFn: () => withLoadLimit((async () => {
      const [daily, monthly] = await Promise.all([
        payroll
          .from("daily_attendance")
          .select("id,day,status,workbook_status,in_time,out_time")
          .eq("employee_id", employeeId!)
          .order("day", { ascending: false })
          .limit(400),
        payroll
          .from("attendance")
          .select(
            "id,pay_month,present,paid_days,weekly_off,holidays,half_days,cl,sl,el,comp_off,lop,ot_hours,source",
          )
          .eq("employee_id", employeeId!)
          .order("pay_month", { ascending: false })
          .limit(24),
      ]);
      if (daily.error) throw daily.error;
      if (monthly.error) throw monthly.error;
      return {
        daily: (daily.data ?? []) as DailyAttendance[],
        monthly: (monthly.data ?? []) as MonthlyAttendance[],
      };
    })()),
  }), account.error);
}

export function usePayslips(enabled = true) {
  const account = useEmployee();
  const employeeId = account.data?.employee.id;
  const clientId = account.data?.employee.client_id;
  return followEmployee(useQuery({
    queryKey: ["payroll-payslips", employeeId],
    enabled: enabled && Boolean(employeeId),
    ...liveRefresh,
    queryFn: () => withLoadLimit((async () => {
      // No company on the employee record: no final payroll runs can exist; show "none" instead of loading forever.
      if (!clientId) return [] as Payslip[];
      const [lines, runs] = await Promise.all([
        payroll.from("payroll_lines").select("*").eq("employee_id", employeeId!),
        payroll
          .from("payroll_runs")
          .select("id,pay_month,status,workflow_stage,locked_at")
          .eq("client_id", clientId!),
      ]);
      if (lines.error) throw lines.error;
      if (runs.error) throw runs.error;
      const finalRuns = new Map(
        ((runs.data ?? []) as PayrollRun[])
          .filter(isFinalPayrollRun)
          .map((run) => [run.id, run]),
      );
      return ((lines.data ?? []) as PayrollLine[])
        .filter((line) => finalRuns.has(line.run_id))
        .map((line) => {
          const run = finalRuns.get(line.run_id)!;
          return { ...line, pay_month: run.pay_month, run_status: run.status };
        })
        .sort((a, b) => b.pay_month.localeCompare(a.pay_month)) as Payslip[];
    })()),
  }), account.error);
}

export function useLeave() {
  const account = useEmployee();
  const employeeId = account.data?.employee.id;
  return followEmployee(useQuery({
    queryKey: ["payroll-leave", employeeId],
    enabled: Boolean(employeeId),
    ...liveRefresh,
    queryFn: () => withLoadLimit((async () => {
      const [opening, context] = await Promise.all([
        payroll.from("leave_opening").select("*").eq("employee_id", employeeId!).maybeSingle(),
        payroll.rpc("ess_leave_context"),
      ]);
      if (opening.error) throw opening.error;
      if (context.error) throw context.error;
      return {
        opening: (opening.data as LeaveOpening | null) ?? null,
        context: (context.data ?? null) as Record<string, unknown> | null,
      };
    })()),
  }), account.error);
}

export function usePayrollTeam(enabled = true) {
  const { user } = useEssAuth();
  return useQuery({
    queryKey: ["payroll-team", user?.id],
    enabled: enabled && Boolean(user),
    staleTime: 5 * 60_000,
    queryFn: () => withLoadLimit((async () => {
      const result = await payroll.rpc("employee_request_team");
      if (result.error) throw result.error;
      return (result.data ?? []) as TeamMember[];
    })()),
  });
}

export function useTeamRequests(enabled = true) {
  const team = usePayrollTeam(enabled);
  const { user, employeeLogin } = useEssAuth();
  const ids = team.data?.filter((member) => member.employee_id !== employeeLogin?.employee_id).map((member) => member.employee_id) ?? [];
  return followEmployee(useQuery({
    queryKey: ["payroll-team-requests", user?.id, ids],
    enabled: enabled && Boolean(user && employeeLogin && team.data),
    ...liveRefresh,
    queryFn: () => withLoadLimit((async () => {
      if (!ids.length) return { requests: [] as EssRequest[], team: team.data ?? [] };
      const result = await payroll
        .from("ess_requests")
        .select("*")
        .in("employee_id", ids)
        .order("created_at", { ascending: false });
      if (result.error) throw result.error;
      return { requests: (result.data ?? []) as EssRequest[], team: team.data ?? [] };
    })()),
  }), team.error);
}

export function useTaxDocuments() {
  const account = useEmployee();
  const employeeId = account.data?.employee.id;
  return followEmployee(useQuery({
    queryKey: ["payroll-tax-documents", employeeId],
    enabled: Boolean(employeeId),
    staleTime: 5 * 60_000,
    queryFn: () => withLoadLimit((async () => {
      const result = await payroll
        .from("employee_tax_documents")
        .select("*")
        .eq("employee_id", employeeId!)
        .order("fy_start", { ascending: false });
      if (result.error) throw result.error;
      return (result.data ?? []) as TaxDocument[];
    })()),
  }), account.error);
}

export async function submitEssRequest(
  employee: Employee,
  kind: string,
  payload: Record<string, unknown>,
) {
  requireReportingManager(employee);
  const result = await payroll.from("ess_requests").insert({
    employee_id: employee.id,
    client_id: employee.client_id,
    kind,
    payload,
  });
  if (result.error) throw result.error;
}

export function usePayrollLoans() {
  const account = useEmployee();
  const employeeId = account.data?.employee.id;
  return followEmployee(useQuery({
    queryKey: ["payroll-loans", employeeId],
    enabled: Boolean(employeeId),
    staleTime: 5 * 60_000,
    queryFn: () => withLoadLimit((async () => {
      if (!employeeId) return [];
      const result = await payroll.from("loans").select("id,kind,amount,emi,recovered,status")
        .eq("employee_id", employeeId).order("start_month", { ascending: false });
      if (result.error) throw result.error;
      return (result.data ?? []) as PayrollLoan[];
    })()),
  }), account.error);
}

export function formatRequestType(kind: string, payload?: EssRequest["payload"]) {
  if (payload && isTravelClaim({ kind, payload })) return "Travel claim";
  return (
    {
      leave: "Leave",
      regularise: "Attendance correction",
      reimbursement: "Expense claim",
      travel: "Travel claim",
      onboarding: "Onboarding update",
      hr_document: "HR document",
      resignation: "Resignation",
      exit: "Exit",
      overtime: "Overtime",
      profile: "Profile update",
      it_declaration: "Tax declaration",
    }[kind] ?? kind.replaceAll("_", " ")
  );
}

export function formatDate(value: string | null | undefined) {
  if (!value) return "—";
  const date = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("en-IN");
}

export function inr(value: number | null | undefined) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(value ?? 0));
}
