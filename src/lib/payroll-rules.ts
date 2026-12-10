import type { EmployeeLogin, EssRequest, PayrollRun } from "./payroll-types";

export const PAYROLL_LIVE_REFRESH_MS = 30_000;

export function needsPasswordChange(login: Pick<EmployeeLogin, "must_change_password">) {
  return Boolean(login.must_change_password);
}

export function postLoginPath(login: Pick<EmployeeLogin, "must_change_password">) {
  return needsPasswordChange(login) ? "/change-password" as const : "/home" as const;
}

const COMPANY_ID_PATTERN = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function companyIdFromInput(value: string) {
  const input = value.trim();
  if (COMPANY_ID_PATTERN.test(input)) return input.toLowerCase();
  try {
    const linkedCompany = new URL(input).searchParams.get("company")?.trim() ?? "";
    if (COMPANY_ID_PATTERN.test(linkedCompany)) return linkedCompany.toLowerCase();
    if (linkedCompany) return linkedCompany; // short Company ID such as FP inside a link
  } catch {
    // A directly entered Company ID is not a URL; validate it below.
  }
  return input;
}

export function isFullCompanyId(value: string) {
  return COMPANY_ID_PATTERN.test(value.trim());
}

/** A short Company ID such as "FP": letters, digits, dash or underscore. */
export function isShortCompanyCode(value: string) {
  return /^[a-z0-9][a-z0-9_-]{0,19}$/i.test(value.trim());
}

export function employeeLoginEmail(companyId: string, employeeCode: string) {
  const company = companyIdFromInput(companyId);
  const code = employeeCode.trim();
  if (!COMPANY_ID_PATTERN.test(company)) {
    throw new Error("This Company ID is not recognised. Check it with your Payroll administrator.");
  }
  if (!/^[a-z0-9_-]{1,40}$/i.test(code)) {
    throw new Error("Enter the employee code exactly as issued by Payroll.");
  }
  return `${code.toLowerCase()}.${company.toLowerCase()}@employee.pinyx.invalid`;
}

export function payrollEmployeeLoginUrl(companyId: string) {
  const url = new URL("https://pinyx-payroll.lovable.app/employee-login");
  url.searchParams.set("company", companyId.trim());
  return url.toString();
}

export function isFinalPayrollRun(run: Pick<PayrollRun, "status" | "workflow_stage" | "locked_at">) {
  const states = [run.status, run.workflow_stage].map((value) => value.trim().toLowerCase());
  if (states.some((value) => ["draft", "open", "pending", "reopened", "in progress"].includes(value))) return false;
  return Boolean(run.locked_at) || states.some((value) => ["locked", "approved"].includes(value));
}

export function formatAttendanceTime(value: string | null | undefined) {
  if (!value) return "—";
  const clock = value.match(/(?:^|T|\s)(\d{2}:\d{2})/)?.[1];
  if (clock) return clock;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
}

function minutes(value: string) {
  const clock = value.match(/(?:^|T|\s)(\d{2}):(\d{2})/);
  return clock ? Number(clock[1]) * 60 + Number(clock[2]) : Number.NaN;
}

export function attendanceHours(start: string | null, end: string | null) {
  if (!start || !end) return "—";
  let from = minutes(start);
  let to = minutes(end);
  if (!Number.isFinite(from) || !Number.isFinite(to)) {
    from = Date.parse(start);
    to = Date.parse(end);
    if (Number.isFinite(from) && Number.isFinite(to)) {
      from /= 60000;
      to /= 60000;
    }
  }
  if (!Number.isFinite(from) || !Number.isFinite(to)) return "—";
  let duration = to - from;
  if (duration < 0) duration += 1440;
  return `${Math.floor(duration / 60)}h ${Math.round(duration % 60)}m`;
}

export function leaveDays(from: string, to: string, halfDay: boolean) {
  const days = (Date.parse(to) - Date.parse(from)) / 86400000 + 1;
  return Number.isFinite(days) && days >= 1 ? (halfDay && days === 1 ? 0.5 : days) : 0;
}

export function requestKindForScreen(screen: string) {
  return (
    {
      Leave: "leave",
      Attendance: "regularise",
      "Expense claim": "reimbursement",
      Travel: "reimbursement",
      Overtime: "overtime",
      "Tax declaration": "it_declaration",
    }[screen] ?? screen.toLowerCase()
  );
}

export function requestMatchesScreen(requestKind: string, screen?: string) {
  if (!screen) return true;
  if (screen === "Expense claim" && requestKind === "travel") return true;
  return requestKind === requestKindForScreen(screen);
}

const managerRequestKinds = new Set(["leave", "regularise", "overtime", "reimbursement"]);

/** HR-only declarations stay out of the manager queue; Payroll admins retain their existing access. */
export function canManagerReviewRequest(kind: string) {
  return managerRequestKinds.has(kind);
}

export function canDecideAssignedRequest(
  request: Pick<EssRequest, "employee_id" | "status" | "kind" | "workflow_version">,
  employeeId: string | undefined,
  assignedIds: readonly string[],
) {
  return Boolean(employeeId && !request.workflow_version && request.status === "Pending" && canManagerReviewRequest(request.kind) && request.employee_id !== employeeId && assignedIds.includes(request.employee_id));
}

export function approvedTeamLeave(requests: readonly EssRequest[], day: string) {
  const validDay = /^\d{4}-\d{2}-\d{2}$/;
  const leave = requests.flatMap((request) => {
    const { from, to } = request.payload;
    return request.kind === "leave" && request.status === "Approved" && typeof from === "string" && typeof to === "string" && validDay.test(from) && validDay.test(to) && from <= to
      ? [{ id: request.id, employeeId: request.employee_id, from, to }] : [];
  });
  return {
    today: new Set(leave.filter(({ from, to }) => from <= day && to >= day).map(({ employeeId }) => employeeId)).size,
    upcoming: leave.filter(({ from }) => from > day).sort((a, b) => a.from.localeCompare(b.from)),
  };
}

export function hasLeaveOverlap(
  requests: { kind: string; status: string; payload: Record<string, unknown> }[],
  from: string,
  to: string,
) {
  return requests.some((request) =>
    request.kind === "leave" &&
    request.status !== "Rejected" &&
    String(request.payload["from"] ?? "") <= to &&
    String(request.payload["to"] ?? "") >= from
  );
}

export const noApproverMessage = "Reporting manager not assigned. Contact HR.";
/** Every employee request needs an assigned reporting manager; nothing is saved without an approver. */
export function requireReportingManager(employee: { manager_employee_id: string | null } | null | undefined) {
  if (!employee) throw new Error("Your employee profile is still loading.");
  if (!employee.manager_employee_id) throw new Error(noApproverMessage);
}
