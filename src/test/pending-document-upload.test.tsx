import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PendingDocumentUpload } from "@/components/ess/PendingDocumentUpload";
import { LifecycleRequestForm, WorkflowDocuments } from "@/components/ess/WorkflowControls";
import { RequestForm } from "@/components/ess/RequestForm";

const calls = vi.hoisted(() => ({ submit: vi.fn(), upload: vi.fn(), list: vi.fn(), download: vi.fn(), history: vi.fn() }));
vi.mock("@/lib/payroll-client", () => ({
  payrollConfig: { mode: "staging" },
  payroll: { storage: { from: () => ({ list: calls.list, download: calls.download }) } },
}));
vi.mock("@/lib/ess/payroll-data", () => ({
  useEmployee: () => ({ data: { employee: { id: "e1", manager_employee_id: "m1" } }, isPending: false }),
  useRequests: () => ({ data: [], isPending: false, error: null }),
}));
vi.mock("@/lib/ess/auth-context", () => ({ useEssAuth: () => ({ user: { id: "employee-user" } }) }));
vi.mock("@/lib/ess/workflow", () => ({
  documentsBucket: "ess-request-documents",
  workflowQueryKey: ["payroll-workflow"],
  isStagedWorkflow: () => true,
  useWorkflowRequests: calls.history,
  workflowCall: calls.submit,
  workflowDecisionFor: vi.fn(),
  confirmsWorkflowDecision: vi.fn(),
  isDefiniteWorkflowRejection: (error: unknown) => error instanceof Error && "status" in error && typeof error.status === "number" && error.status >= 400 && error.status < 500,
  WorkflowError: class WorkflowError extends Error {
    constructor(message: string, readonly status?: number) { super(message); }
  },
}));
vi.mock("@/lib/ess/documents", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/ess/documents")>(),
  uploadWorkflowDocument: calls.upload,
}));

beforeEach(() => {
  calls.history.mockReturnValue({ data: undefined, isPending: true, error: null });
});

afterEach(() => {
  calls.submit.mockReset();
  calls.upload.mockReset();
  calls.list.mockReset();
  calls.download.mockReset();
  calls.history.mockReset();
});

function renderForm() {
  const query = new QueryClient();
  return render(<QueryClientProvider client={query}><PendingDocumentUpload documentTypes={["Aadhaar", "PAN Card"]} /></QueryClientProvider>);
}

function chooseDocument() {
  const file = new window.File(["proof"], "Aadhaar card.pdf", { type: "application/pdf" });
  fireEvent.change(screen.getByLabelText("Pending document"), { target: { value: "Aadhaar" } });
  fireEvent.change(screen.getByLabelText(/Document file/), { target: { files: [file] } });
  return file;
}

const saved = {
  id: "will-be-replaced",
  client_id: "company-id",
  employee_id: "employee-id",
  status: "Pending",
  revision: 0,
};

describe("One-step pending document form", () => {
  it("opens HR request and upload forms without waiting for request history", () => {
    const query = new QueryClient();
    render(<QueryClientProvider client={query}>
      <LifecycleRequestForm kinds={["resignation"]} />
      <PendingDocumentUpload documentTypes={["Aadhaar"]} />
    </QueryClientProvider>);

    expect(screen.getByRole("button", { name: "Submit for approval" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Upload and send for review" })).toBeEnabled();
    expect(calls.history).not.toHaveBeenCalled();
  });

  it("submits an HR request and attaches the selected private document", async () => {
    calls.submit.mockImplementation(async (input: { request_id: string }) => ({ ...saved, id: input.request_id }));
    calls.upload.mockResolvedValue("confirmed-path");
    renderForm();
    const file = chooseDocument();
    fireEvent.submit(screen.getByRole("button", { name: "Upload and send for review" }).closest("form")!);

    expect(await screen.findByText(/Document uploaded and sent to your reporting manager/)).toBeInTheDocument();
    expect(calls.submit).toHaveBeenCalledTimes(1);
    expect(calls.submit.mock.calls[0]?.[0]).toMatchObject({
      method: "submit",
      kind: "hr_document",
      payload: { document_type: "Aadhaar", reason: "Aadhaar submitted for verification." },
    });
    expect(calls.upload).toHaveBeenCalledWith(expect.objectContaining({ client_id: "company-id", employee_id: "employee-id" }), file, expect.stringContaining("/employee-id/"));
  });

  it("retries an uncertain upload with the same request ID and private file path", async () => {
    calls.submit.mockImplementation(async (input: { request_id: string }) => ({ ...saved, id: input.request_id }));
    calls.upload.mockRejectedValueOnce(new Error("Document upload was not confirmed. Retry the same file.")).mockResolvedValueOnce("confirmed-path");
    renderForm();
    chooseDocument();
    fireEvent.submit(screen.getByRole("button", { name: "Upload and send for review" }).closest("form")!);

    expect(await screen.findByRole("alert")).toHaveTextContent("Request saved. Document upload was not confirmed.");
    fireEvent.submit(screen.getByRole("button", { name: "Retry document upload" }).closest("form")!);
    await waitFor(() => expect(calls.upload).toHaveBeenCalledTimes(2));

    expect(calls.submit).toHaveBeenCalledTimes(2);
    expect(calls.submit.mock.calls[0]?.[0].request_id).toBe(calls.submit.mock.calls[1]?.[0].request_id);
    expect(calls.upload.mock.calls[0]?.[2]).toBe(calls.upload.mock.calls[1]?.[2]);
    expect(await screen.findByText(/Document uploaded and sent to your reporting manager/)).toBeInTheDocument();
  });
});

describe("Request form loading", () => {
  for (const kind of ["Attendance", "Expense claim", "Travel", "Overtime", "Tax declaration"] as const) {
    it(`${kind} does not wait for request history`, () => {
      const query = new QueryClient();
      render(<QueryClientProvider client={query}><RequestForm kind={kind} /></QueryClientProvider>);

      expect(screen.getByRole("button", { name: "Submit for approval" })).toBeEnabled();
      expect(calls.history).toHaveBeenCalledWith(false);
    });
  }

  it("keeps the leave overlap history requirement", () => {
    const query = new QueryClient();
    render(<QueryClientProvider client={query}><RequestForm kind="Leave" /></QueryClientProvider>);

    expect(screen.getByRole("button", { name: "Submit for approval" })).toBeDisabled();
    expect(calls.history).toHaveBeenCalledWith(true);
  });
});

describe("Existing request attachments", () => {
  it("uses the same private path when an uncertain attachment upload is retried", async () => {
    calls.list.mockResolvedValue({ data: [], error: null });
    calls.upload.mockRejectedValueOnce(new Error("Document upload was not confirmed. Retry the same file.")).mockResolvedValueOnce("confirmed-path");
    const request = {
      ...saved,
      id: "document-request",
      kind: "hr_document",
      payload: {},
      workflow_version: 1,
      stage: "HR_ADMIN_3",
      is_own: true,
      can_decide: false,
      employee_name: "Test Employee",
      created_at: "",
      decided_at: null,
      decision_note: "",
    } as ComponentProps<typeof WorkflowDocuments>["request"];
    const query = new QueryClient();
    render(<QueryClientProvider client={query}><WorkflowDocuments request={request} /></QueryClientProvider>);
    const file = new window.File(["proof"], "PAN Card.pdf", { type: "application/pdf" });
    fireEvent.change(screen.getByLabelText("Attach private document"), { target: { files: [file] } });

    expect(await screen.findByRole("alert")).toHaveTextContent("Document upload was not confirmed.");
    fireEvent.click(screen.getByRole("button", { name: "Retry document upload" }));
    await waitFor(() => expect(calls.upload).toHaveBeenCalledTimes(2));
    expect(calls.upload.mock.calls[0]?.[2]).toBe(calls.upload.mock.calls[1]?.[2]);
    expect(calls.upload.mock.calls[0]?.[0]).toBe(request);
  });
});
