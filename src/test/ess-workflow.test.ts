import { afterEach, describe, expect, it, vi } from "vitest";
import { confirmsWorkflowDecision, isAwaitingDecision, isConfirmedForward, isDefiniteWorkflowRejection, loadWorkflowRequests, requestActivity, requestStatus, WorkflowError, workflowCall, workflowDecisionFor, type WorkflowRequest } from "@/lib/ess/workflow";
import { canDecideAssignedRequest, requestMatchesScreen } from "@/lib/payroll-rules";
import { livePayroll, resolvePayrollEnvironment } from "@/lib/ess/payroll-environment";
import { formatRequestType } from "@/lib/ess/payroll-data";

const env = vi.hoisted(() => ({ mode: "live", apiOrigin: "https://payroll-staging.example.com" }));
vi.mock("@/lib/payroll-client", () => ({ payrollConfig: env, payroll: { auth: { getSession: async () => ({ data: { session: { access_token: "fixture-token" } } }) } } }));
afterEach(() => { env.mode = "live"; vi.unstubAllGlobals(); });
const staging = ["true", "https://exampletest.supabase.co", "sb_publishable_staging_test", "https://payroll-staging.example.com"] as const;

const request: WorkflowRequest = { id: "request", client_id: "company", employee_id: "employee", employee_name: "Employee", kind: "travel", payload: {}, status: "Pending", stage: "Manager", revision: 0, workflow_version: 1, is_own: false, can_decide: true, decision_note: "", created_at: "", decided_at: null };

describe("Staged Payroll workflow", () => {
  it("keeps the new workflow off on production even if the preview flag is set", () => {
    expect(resolvePayrollEnvironment("pinyxess.online", ...staging).mode).toBe("live");
    expect(resolvePayrollEnvironment("pinyx-employee-hub.lovable.app", ...staging).mode).toBe("live");
    expect(resolvePayrollEnvironment("localhost").mode).toBe("live");
  });
  it("blocks incomplete staging and known live Payroll connections in opted-in previews", () => {
    expect(resolvePayrollEnvironment("localhost", "true").mode).toBe("unconfigured");
    expect(resolvePayrollEnvironment("localhost", "true", livePayroll.url, staging[2], staging[3]).mode).toBe("unconfigured");
    expect(resolvePayrollEnvironment("localhost", "true", staging[1], livePayroll.key, staging[3]).mode).toBe("unconfigured");
    expect(resolvePayrollEnvironment("localhost", "true", staging[1], staging[2], livePayroll.apiOrigin).mode).toBe("unconfigured");
  });
  it("uses a separate sign-in for the isolated Payroll project", () => {
    expect(resolvePayrollEnvironment("localhost", ...staging)).toMatchObject({ mode: "staging", url: staging[1], apiOrigin: staging[3], storageKey: "pinyx-ess-staging-auth:exampletest.supabase.co" });
  });
  it("sends authorised forwarding with the exact request revision and selected receiver", async () => {
    env.mode = "staging";
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: { status: "Forwarded", revision: 1 } })));
    vi.stubGlobal("fetch", fetchMock);
    const input = { method: "decision", request_id: "request", revision: 0, action: "forward", receiver: "accounts-user", note: "Checked" } as const;
    await expect(workflowCall(input)).resolves.toEqual({ status: "Forwarded", revision: 1 });
    expect(fetchMock).toHaveBeenCalledWith(`${staging[3]}/api/public/ess/requests`, expect.objectContaining({ method: "POST", redirect: "error", headers: { Authorization: "Bearer fixture-token", "Content-Type": "application/json" }, body: JSON.stringify(input) }));
  });
  it("does not send workflow writes when Payroll is unconfigured", async () => {
    env.mode = "unconfigured";
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(workflowCall({ method: "submit", request_id: "request", kind: "resignation", payload: {} })).rejects.toThrow("not enabled here");
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("loads older request pages in parallel instead of waiting for each page serially", async () => {
    let active = 0;
    let greatestConcurrency = 0;
    const offsets: number[] = [];
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
      const offset = JSON.parse(String(init.body)).offset as number;
      offsets.push(offset);
      if (offset > 0) {
        active += 1;
        greatestConcurrency = Math.max(greatestConcurrency, active);
        await new Promise((resolve) => setTimeout(resolve, 5));
        active -= 1;
      }
      const length = offset === 0 || offset === 100 ? 100 : 0;
      return new Response(JSON.stringify({ data: Array.from({ length }, () => request) }));
    }));

    const rows = await loadWorkflowRequests();

    expect(rows).toHaveLength(200);
    expect(offsets).toEqual([0, 100, 200, 300]);
    expect(greatestConcurrency).toBe(3);
  });
  it("uses only one request-list call when the first page is complete", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ data: [request] })));
    vi.stubGlobal("fetch", fetchMock);

    await expect(loadWorkflowRequests()).resolves.toEqual([request]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it("requires managers to forward both kinds of claims instead of final-approving them", () => {
    expect(workflowDecisionFor(request)).toBe("forward");
    expect(workflowDecisionFor({ ...request, kind: "reimbursement" })).toBe("forward");
    expect(workflowDecisionFor({ ...request, status: "Forwarded", stage: "Final", current_approver: "accounts-user", revision: 1 })).toBe("approve");
  });
  it("only shows Forwarded and awaits final approval when Payroll assigned a recipient", () => {
    const forwarded = { ...request, status: "Forwarded", stage: "Final", current_approver: "accounts-user", revision: 1 };
    expect(isConfirmedForward(forwarded)).toBe(true);
    expect(requestStatus(forwarded)).toBe("Forwarded");
    expect(isAwaitingDecision(forwarded)).toBe(true);
    const unconfirmed = { ...forwarded, current_approver: null };
    expect(requestStatus(unconfirmed)).toBe("Status unconfirmed");
    expect(isAwaitingDecision(unconfirmed)).toBe(false);
    expect(workflowDecisionFor(unconfirmed)).toBeNull();
    expect(requestStatus({ ...forwarded, stage: "Manager" })).toBe("Status unconfirmed");
    expect(requestStatus({ ...forwarded, workflow_version: 0 })).toBe("Status unconfirmed");
    expect(requestStatus({ ...forwarded, status: "Approved" })).toBe("Approved");
    expect(isAwaitingDecision({ ...forwarded, status: "Approved" })).toBe(false);
  });
  it("does not give a reporting manager a decision on HR requests that Payroll disallows", () => {
    expect(workflowDecisionFor({ ...request, kind: "resignation", stage: "HR_ADMIN_3", can_decide: false })).toBeNull();
    expect(workflowDecisionFor({ ...request, kind: "onboarding", stage: "HR_ADMIN_3", can_decide: true })).toBe("approve");
  });
  it("requires a valid deciding stage for that request type", () => {
    expect(workflowDecisionFor({ ...request, kind: "hr_document" })).toBeNull();
    expect(workflowDecisionFor({ ...request, stage: "AssignmentRequired" })).toBeNull();
    expect(workflowDecisionFor({ ...request, stage: "Final", current_approver: "accounts-user" })).toBeNull();
  });
  it("distinguishes forwarding from a final decision even when Payroll sets decided_at", () => {
    const forwarded = { ...request, status: "Forwarded", stage: "Final", current_approver: "accounts-user", decided_at: "2026-11-19T10:00:00Z" };
    expect(requestActivity(forwarded)).toMatchObject({ event: "Forwarded", date: forwarded.decided_at });
    expect(requestActivity({ ...forwarded, status: "Approved" })).toMatchObject({ event: "Decided" });
    expect(requestActivity({ ...forwarded, current_approver: null })).toMatchObject({ event: "Submitted" });
  });
  it("does not use the submission date as a missing forward or final decision date", () => {
    expect(requestActivity({ ...request, status: "Approved", created_at: "2026-11-19T10:00:00Z" })).toEqual({ event: "Decided", date: null, sortDate: "2026-11-19T10:00:00Z" });
  });
  it("requires Payroll to confirm the requested action and next revision", () => {
    const forwarded = { ...request, status: "Forwarded", stage: "Final", current_approver: "accounts-user", revision: 1 };
    expect(confirmsWorkflowDecision(forwarded, request, "forward", "accounts-user")).toBe(true);
    expect(confirmsWorkflowDecision(forwarded, request, "approve")).toBe(false);
    expect(confirmsWorkflowDecision(forwarded, request, "forward", "hr-user")).toBe(false);
    expect(confirmsWorkflowDecision({ ...forwarded, revision: 2 }, request, "forward", "accounts-user")).toBe(false);
  });
  it("does not count a versioned pending claim as a legacy manager action", () => {
    const claim = { ...request, kind: "reimbursement" };
    expect(canDecideAssignedRequest(claim, "manager", [claim.employee_id])).toBe(false);
    expect(canDecideAssignedRequest({ ...claim, workflow_version: 0 }, "manager", [claim.employee_id])).toBe(true);
  });
  it("includes versioned travel claims in the expense history and receipt list", () => {
    expect(requestMatchesScreen("travel", "Expense claim")).toBe(true);
    expect(requestMatchesScreen("leave", "Expense claim")).toBe(false);
  });
  it("identifies legacy travel reimbursements as travel without relabeling regular expenses", () => {
    expect(formatRequestType("reimbursement", { category: "Travel" })).toBe("Travel claim");
    expect(formatRequestType("reimbursement", { category: "Medical" })).toBe("Expense claim");
  });
  it("does not decide on own, concluded or legacy requests through the new API", () => {
    expect(workflowDecisionFor({ ...request, is_own: true })).toBeNull();
    expect(workflowDecisionFor({ ...request, status: "Approved" })).toBeNull();
    expect(workflowDecisionFor({ ...request, workflow_version: 0 })).toBeNull();
  });
  it("keeps an ambiguous submission on the same request ID for retry", () => {
    expect(isDefiniteWorkflowRejection(new WorkflowError("Network error"))).toBe(false);
    expect(isDefiniteWorkflowRejection(new WorkflowError("Workflow not active", 503))).toBe(false);
    expect(isDefiniteWorkflowRejection(new WorkflowError("Invalid request fields", 400))).toBe(true);
  });
});

describe("Manager-first document approvals (Payroll workflow version 2)", () => {
  const doc = { ...request, kind: "hr_document", workflow_version: 2 } as WorkflowRequest;
  it("lets the reporting manager approve a document at the Manager stage", () => {
    expect(workflowDecisionFor(doc)).toBe("approve");
  });
  it("treats a manager approval as confirmed only when it moves to HR/Admin Level 3 and stays Pending", () => {
    expect(confirmsWorkflowDecision({ ...doc, stage: "HR_ADMIN_3", revision: 1 }, doc, "approve")).toBe(true);
    expect(confirmsWorkflowDecision({ ...doc, status: "Approved", revision: 1 }, doc, "approve")).toBe(false);
  });
  it("treats HR's approval as final", () => {
    const atHr = { ...doc, stage: "HR_ADMIN_3", revision: 1 };
    expect(confirmsWorkflowDecision({ ...atHr, status: "Approved", revision: 2 }, atHr, "approve")).toBe(true);
  });
});
