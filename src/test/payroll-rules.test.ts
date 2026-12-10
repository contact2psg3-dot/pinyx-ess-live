import { describe, expect, it } from "vitest";
import { expenseClaimPayload, overtimePayload } from "@/lib/ess/request-payloads";
import { approvedTeamLeave, attendanceHours, canDecideAssignedRequest, canManagerReviewRequest, companyIdFromInput, employeeLoginEmail, formatAttendanceTime, hasLeaveOverlap, isFinalPayrollRun, leaveDays, PAYROLL_LIVE_REFRESH_MS, payrollEmployeeLoginUrl, postLoginPath, requestKindForScreen, requestMatchesScreen } from "@/lib/payroll-rules";

describe("Payroll employee access rules", () => {
  it("counts only approved team leave, once per employee for the selected day", () => {
    const make = (id: string, status: string, from: string, to: string) => ({ id, client_id: "company", employee_id: "report", kind: "leave", payload: { from, to }, status, decision_note: "", created_at: "", decided_at: null });
    const rows = [make("ongoing", "Approved", "2026-11-18", "2026-11-19"), make("same-person", "Approved", "2026-11-19", "2026-11-19"), make("pending", "Pending", "2026-11-20", "2026-11-21"), make("approved", "Approved", "2026-11-23", "2026-11-24")];
    expect(approvedTeamLeave(rows, "2026-11-19")).toEqual({ today: 1, upcoming: [{ id: "approved", employeeId: "report", from: "2026-11-23", to: "2026-11-24" }] });
  });
  it("accepts only the Company ID without requiring a full login link", () => {
    const company = "AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA";
    expect(employeeLoginEmail(` ${company} `, " FP0041 ")).toBe(`fp0041.${company.toLowerCase()}@employee.pinyx.invalid`);
  });

  it("extracts the Company ID when an employee pastes a Payroll or ESS login link", () => {
    const company = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    const payrollLink = `https://pinyx-payroll.lovable.app/employee-login?company=${company.toUpperCase()}`;
    const essLink = `https://pinyx-employee-hub.lovable.app/login?company=${company}`;
    expect(companyIdFromInput(payrollLink)).toBe(company);
    expect(employeeLoginEmail(essLink, "FP0041")).toBe(`fp0041.${company}@employee.pinyx.invalid`);
  });

  it("rejects a short company code such as FP before authentication", () => {
    expect(() => employeeLoginEmail("FP", "FP0041")).toThrow("Company ID is not recognised");
  });

  it("requires the Payroll-issued employee code format", () => {
    const company = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    expect(() => employeeLoginEmail(company, "FP 0041")).toThrow("employee code exactly");
  });

  it("refreshes live leave and attendance data every 30 seconds", () => {
    expect(PAYROLL_LIVE_REFRESH_MS).toBe(30_000);
  });

  it("routes temporary-password employees to password change before home", () => {
    expect(postLoginPath({ must_change_password: true })).toBe("/change-password");
    expect(postLoginPath({ must_change_password: false })).toBe("/home");
  });

  it("keeps asking for a password change while Payroll still flags the login, whatever is saved on the account", () => {
    expect(postLoginPath({ must_change_password: true }, )).toBe("/change-password");
  });

  it("links temporary-password users to the same company in Payroll", () => {
    const company = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    expect(payrollEmployeeLoginUrl(company)).toBe(`https://pinyx-payroll.lovable.app/employee-login?company=${company}`);
  });

  it("accepts locked payroll months", () => {
    expect(isFinalPayrollRun({ status: "Locked", workflow_stage: "Final", locked_at: null })).toBe(true);
  });

  it("accepts approved payroll months", () => {
    expect(isFinalPayrollRun({ status: "Approved", workflow_stage: "", locked_at: null })).toBe(true);
  });

  it("hides draft and open payroll months", () => {
    expect(isFinalPayrollRun({ status: "Draft", workflow_stage: "Open", locked_at: null })).toBe(false);
  });

  it("hides a reopened payroll month even with an old lock timestamp", () => {
    expect(isFinalPayrollRun({ status: "Reopened", workflow_stage: "Open", locked_at: "2026-11-01" })).toBe(false);
  });

  it("formats stored attendance times without creating invalid dates", () => {
    expect(formatAttendanceTime("09:05")).toBe("09:05");
    expect(formatAttendanceTime("2026-11-16T18:30:00+05:30")).toBe("18:30");
  });

  it("calculates hours from Payroll time-only values", () => {
    expect(attendanceHours("09:00", "17:45")).toBe("8h 45m");
  });

  it("counts a single half-day leave as 0.5 days", () => {
    expect(leaveDays("2026-11-16", "2026-11-16", true)).toBe(0.5);
  });

  it("rejects reversed leave dates", () => {
    expect(leaveDays("2026-11-17", "2026-11-16", false)).toBe(0);
  });

  it("maps each supported screen to its Payroll request kind", () => {
    expect(requestKindForScreen("Leave")).toBe("leave");
    expect(requestKindForScreen("Attendance")).toBe("regularise");
    expect(requestKindForScreen("Tax declaration")).toBe("it_declaration");
  });

  it("blocks leave dates that overlap a pending request", () => {
    const requests = [{ kind: "leave", status: "Pending", payload: { from: "2026-11-20", to: "2026-11-22" } }];
    expect(hasLeaveOverlap(requests, "2026-11-21", "2026-11-23")).toBe(true);
    expect(hasLeaveOverlap(requests, "2026-11-23", "2026-11-24")).toBe(false);
  });

  it("does not mix attendance corrections into leave history", () => {
    expect(requestMatchesScreen("regularise", "Leave")).toBe(false);
    expect(requestMatchesScreen("leave", "Leave")).toBe(true);
  });

  it("allows decisions only for assigned pending manager requests, never one's own request", () => {
    const pending = { employee_id: "report", status: "Pending", kind: "leave" };
    expect(canDecideAssignedRequest(pending, "manager", ["report"])).toBe(true);
    expect(canDecideAssignedRequest(pending, "report", ["report"])).toBe(false);
    expect(canDecideAssignedRequest(pending, "manager", ["other"])).toBe(false);
    expect(canDecideAssignedRequest({ ...pending, status: "Approved" }, "manager", ["report"])).toBe(false);
  });

  it("keeps tax declarations with HR and allows managers to review attendance and expenses", () => {
    expect(canManagerReviewRequest("regularise")).toBe(true);
    expect(canManagerReviewRequest("overtime")).toBe(true);
    expect(canManagerReviewRequest("reimbursement")).toBe(true);
    expect(canManagerReviewRequest("it_declaration")).toBe(false);
    expect(canDecideAssignedRequest({ employee_id: "report", status: "Pending", kind: "it_declaration" }, "manager", ["report"])).toBe(false);
  });

  it("sends expense claims in Payroll's reimbursement format", () => {
    expect(requestKindForScreen("Expense claim")).toBe("reimbursement");
    expect(requestKindForScreen("Travel")).toBe("reimbursement");
    expect(expenseClaimPayload("2026-11-19", "Travel", "254.50", " Taxi fare ")).toEqual({ date: "2026-11-19", category: "Travel", amount: 254.5, note: "Taxi fare" });
    expect(() => expenseClaimPayload("2026-11-19", "Travel", "0", "Taxi fare")).toThrow();
  });

  it("sends overtime in Payroll's existing format and limits it to 16 hours", () => {
    expect(requestKindForScreen("Overtime")).toBe("overtime");
    expect(overtimePayload("2026-11-19", "16", "Month end")).toEqual({ date: "2026-11-19", hours: 16, reason: "Month end" });
    expect(() => overtimePayload("2026-11-19", "16.5", "Month end")).toThrow();
  });
});

import { isOldAppCache } from "@/lib/ess/pwa";
import { describe as d2, it as i2, expect as e2 } from "vitest";
d2("old installed-app cache cleanup", () => {
  i2("removes the leftover caches seen on the employee's device", () => {
    e2(isOldAppCache("workbox-precache-v2-https://pinyx-employee-hub.lovable.app/")).toBe(true);
    e2(isOldAppCache("pinyx-hashed-assets")).toBe(true);
  });
  i2("leaves other caches alone", () => {
    e2(isOldAppCache("firebase-messaging")).toBe(false);
  });
});

d2("Short Company ID in a link", () => {
  i2("reads FP from a pasted ESS login link", () => {
    e2(companyIdFromInput("https://pinyx-employee-hub.lovable.app/login?company=FP")).toBe("FP");
  });
});

import { requireReportingManager, noApproverMessage } from "@/lib/payroll-rules";
describe("approver required", () => {
  it("blocks a request when no reporting manager is set", () => {
    expect(() => requireReportingManager({ manager_employee_id: null })).toThrow(noApproverMessage);
  });
  it("allows a request when a reporting manager is set", () => {
    expect(() => requireReportingManager({ manager_employee_id: "m1" })).not.toThrow();
  });
});
