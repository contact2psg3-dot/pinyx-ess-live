import { useQuery } from "@tanstack/react-query";
import { payroll, payrollConfig } from "@/lib/payroll-client";
import type { EssRequest } from "@/lib/payroll-types";
import { PAYROLL_LIVE_REFRESH_MS } from "@/lib/payroll-rules";
import { useEssAuth } from "./auth-context";

export const workflowQueryKey = ["payroll-workflow"] as const;
export const documentsBucket = "ess-request-documents";
export type LifecycleRequestKind = "onboarding" | "hr_document" | "resignation" | "exit";
export type WorkflowRequest = EssRequest & {
  stage: string;
  revision: number;
  workflow_version: number;
  is_own: boolean;
  can_decide: boolean;
  employee_name: string;
  current_approver?: string | null;
};
export type Receiver = { user_id: string; name: string; role: "HR_ADMIN_3" | "ACCOUNTS" };
type Action = "approve" | "reject" | "forward";
type Submit = { method: "submit"; request_id: string; kind: string; payload: Record<string, unknown> };
type Input = Submit | { method: "list"; offset: number } | { method: "receivers"; request_id: string } |
  { method: "decision"; request_id: string; revision: number; action: Action; receiver?: string; note: string };

/** Payroll's versioned approval workflow is live in production (verified end to end in isolated staging) and in staging; never when unconfigured. */
export function isStagedWorkflow() {
  return payrollConfig.mode === "staging" || payrollConfig.mode === "live";
}

const WORKFLOW_PAGE_SIZE = 100;
const WORKFLOW_PARALLEL_PAGES = 3;

/** Load the common first page alone, then fetch older pages in small parallel batches. */
export async function loadWorkflowRequests(signal?: AbortSignal) {
  const readPage = async (offset: number) => {
    const page = await workflowCall<WorkflowRequest[]>({ method: "list", offset }, signal);
    if (!Array.isArray(page)) throw new Error("Payroll did not return the request list.");
    return page;
  };
  const first = await readPage(0);
  if (first.length < WORKFLOW_PAGE_SIZE) return first;

  const rows = [...first];
  for (let offset = WORKFLOW_PAGE_SIZE; offset <= 1_000_000; offset += WORKFLOW_PAGE_SIZE * WORKFLOW_PARALLEL_PAGES) {
    const pages = await Promise.all(Array.from({ length: WORKFLOW_PARALLEL_PAGES }, (_, index) => readPage(offset + index * WORKFLOW_PAGE_SIZE)));
    rows.push(...pages.flat());
    if (pages.some((page) => page.length < WORKFLOW_PAGE_SIZE)) return rows;
  }
  throw new Error("Payroll returned too many requests to display.");
}

export function useWorkflowRequests(enabled = true) {
  const { user, employeeLogin } = useEssAuth();
  return useQuery({
    queryKey: [...workflowQueryKey, user?.id, employeeLogin?.client_id],
    enabled: enabled && isStagedWorkflow() && Boolean(user && employeeLogin && !employeeLogin.must_change_password),
    refetchInterval: PAYROLL_LIVE_REFRESH_MS,
    // Module changes reuse cached requests immediately; 30-second and focus refreshes still run.
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: "always",
    retry: false,
    queryFn: ({ signal }) => loadWorkflowRequests(signal),
  });
}

export class WorkflowError extends Error {
  constructor(message: string, readonly status?: number) { super(message); }
}

export async function workflowCall<T>(input: Input, signal?: AbortSignal): Promise<T> {
  if (!isStagedWorkflow() || !("apiOrigin" in payrollConfig)) throw new WorkflowError("The new Payroll request workflow is not enabled here.");
  const { data } = await payroll.auth.getSession();
  if (!data.session?.access_token) throw new WorkflowError("Sign in again", 401);
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) abort();
  else signal?.addEventListener("abort", abort, { once: true });
  const timeout = setTimeout(abort, 20_000);
  try {
    const response = await fetch(`${payrollConfig.apiOrigin}/api/public/ess/requests`, {
      method: "POST", headers: { Authorization: `Bearer ${data.session.access_token}`, "Content-Type": "application/json" },
      body: JSON.stringify(input), signal: controller.signal, redirect: "error",
    });
    const body = await response.json().catch(() => null) as { data?: T; error?: string } | null;
    if (!response.ok) throw new WorkflowError(body?.error || "Payroll could not complete the request.", response.status);
    if (body?.data == null) throw new WorkflowError("Payroll did not confirm the request. Try again.");
    return body.data;
  } catch (error) {
    if (error instanceof WorkflowError) throw error;
    throw new WorkflowError("Can't reach Payroll right now. Try again.");
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abort);
  }
}

export function isDefiniteWorkflowRejection(error: unknown) {
  return error instanceof WorkflowError && error.status !== undefined && error.status >= 400 && error.status < 500;
}

type RequestState = Pick<EssRequest, "status" | "kind" | "stage" | "current_approver" | "workflow_version">;

export function isTravelClaim(request: Pick<EssRequest, "kind" | "payload">) {
  return request.kind === "travel" || (request.kind === "reimbursement" && request.payload["category"] === "Travel");
}

export function isConfirmedForward(request: RequestState) {
  return request.status === "Forwarded" && request.workflow_version === 1 && request.stage === "Final" && Boolean(request.current_approver) && ["reimbursement", "travel"].includes(request.kind);
}

export function requestStatus(request: RequestState) {
  return request.status === "Forwarded" && !isConfirmedForward(request) ? "Status unconfirmed" : request.status;
}

export function isAwaitingDecision(request: RequestState) {
  return request.status === "Pending" || isConfirmedForward(request);
}

export function requestActivity(request: RequestState & Pick<EssRequest, "created_at" | "decided_at">) {
  const status = requestStatus(request);
  const event = status === "Approved" || status === "Rejected" ? "Decided" : status === "Forwarded" ? "Forwarded" : "Submitted";
  return { event, date: event === "Submitted" ? request.created_at : request.decided_at, sortDate: event === "Submitted" ? request.created_at : request.decided_at ?? request.created_at };
}

/** Payroll's versioned workflow: 1 = earlier staging contract, 2 = manager-first document approvals (Payroll 0079). */
export function isVersionedWorkflow(request: Pick<EssRequest, "workflow_version">) {
  return request.workflow_version === 1 || request.workflow_version === 2;
}

export const documentKinds = ["onboarding", "hr_document", "resignation", "exit", "it_declaration"];

export function confirmsWorkflowDecision(saved: WorkflowRequest, previous: WorkflowRequest, action: Action, receiver?: string) {
  if (saved.id !== previous.id || saved.workflow_version !== previous.workflow_version || !isVersionedWorkflow(saved) || saved.revision !== previous.revision + 1) return false;
  if (action === "forward") return isConfirmedForward(saved) && saved.current_approver === receiver;
  // Version 2: a manager approval only moves the request on to HR/Admin Level 3; it stays Pending until HR decides.
  if (action === "approve" && saved.workflow_version === 2 && previous.stage === "Manager") return saved.status === "Pending" && saved.stage === "HR_ADMIN_3";
  return saved.status === (action === "approve" ? "Approved" : "Rejected");
}

export function workflowDecisionFor(request: WorkflowRequest) {
  if (!isVersionedWorkflow(request) || request.can_decide !== true || request.is_own || !isAwaitingDecision(request)) return null;
  if (request.workflow_version === 2) return request.stage === "Manager" || request.stage === "HR_ADMIN_3" ? "approve" : null;
  if (request.stage === "Final") return isConfirmedForward(request) ? "approve" : null;
  if (request.stage === "HR_ADMIN_3") return ["onboarding", "hr_document", "resignation", "exit", "it_declaration"].includes(request.kind) ? "approve" : null;
  if (request.stage !== "Manager") return null;
  if (["reimbursement", "travel"].includes(request.kind)) return "forward";
  return ["leave", "regularise", "overtime"].includes(request.kind) ? "approve" : null;
}

export function workflowStage(stage: string) {
  return ({ Manager: "Reporting manager", HR_ADMIN_3: "HR/Admin Level 3", Final: "Accounts / HR", AssignmentRequired: "Reporting manager assignment needed", Legacy: "Original request" } as Record<string, string>)[stage] ?? stage;
}
