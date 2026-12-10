import { afterEach, describe, expect, it, vi } from "vitest";
import { documentFileError, uploadWorkflowDocument, workflowDocumentPath } from "@/lib/ess/documents";

const storage = vi.hoisted(() => ({ upload: vi.fn(), list: vi.fn() }));
const env = vi.hoisted(() => ({ mode: "staging", apiOrigin: "https://payroll-staging.example.com" }));
vi.mock("@/lib/payroll-client", () => ({
  payrollConfig: env,
  payroll: {
    auth: { getSession: async () => ({ data: { session: null } }) },
    storage: { from: () => ({ upload: storage.upload, list: storage.list }) },
  },
}));

afterEach(() => {
  env.mode = "staging";
  storage.upload.mockReset();
  storage.list.mockReset();
});

const request = { id: "request-id", client_id: "company-id", employee_id: "employee-id" };
const file = (name: string, size: number, type: string) => ({ name, size, type }) as File;

describe("Pending document uploads", () => {
  it("accepts PDF, JPEG, PNG and DOCX files up to exactly 10 MiB", () => {
    expect(documentFileError(file("aadhaar.pdf", 5_242_880, "application/pdf"))).toBeNull();
    expect(documentFileError(file("pan.jpg", 1, "image/jpeg"))).toBeNull();
    expect(documentFileError(file("photo.png", 1, "image/png"))).toBeNull();
    expect(documentFileError(file("experience.docx", 1, "application/vnd.openxmlformats-officedocument.wordprocessingml.document"))).toBeNull();
  });

  it("rejects empty, oversized and unsupported files", () => {
    expect(documentFileError(file("empty.pdf", 0, "application/pdf"))).toMatch("Choose a PDF");
    expect(documentFileError(file("large.pdf", 5_242_881, "application/pdf"))).toMatch("5 MB");
    expect(documentFileError(file("script.pdf", 100, "application/x-msdownload"))).toMatch("Choose a PDF");
  });

  it("scopes private files to the company, employee and request and sanitizes the filename", () => {
    expect(workflowDocumentPath(request, "Aadhaar card final.pdf", "fixed-id")).toBe("company-id/employee-id/request-id/fixed-id-Aadhaar_card_final.pdf");
  });

  it("confirms an ambiguous retry by finding the same private path without overwriting it", async () => {
    const document = new File(["proof"], "PAN Card.pdf", { type: "application/pdf" });
    const path = workflowDocumentPath(request, document.name, "same-upload");
    storage.upload.mockResolvedValue({ error: new Error("network") });
    storage.list.mockResolvedValue({ error: null, data: [{ name: "same-upload-PAN_Card.pdf" }] });
    await expect(uploadWorkflowDocument(request, document, path)).resolves.toBe(path);
    expect(storage.upload).toHaveBeenCalledWith(path, document, { upsert: false });
  });

  it("does not claim an upload when Payroll cannot confirm the file", async () => {
    storage.upload.mockResolvedValue({ error: new Error("denied") });
    storage.list.mockResolvedValue({ error: null, data: [] });
    await expect(uploadWorkflowDocument(request, new File(["proof"], "PAN.pdf", { type: "application/pdf" }))).rejects.toThrow("not confirmed");
  });

  it("never attempts a document write when Payroll is unconfigured", async () => {
    env.mode = "unconfigured";
    await expect(uploadWorkflowDocument(request, new File(["proof"], "PAN.pdf", { type: "application/pdf" }))).rejects.toThrow("not enabled");
    expect(storage.upload).not.toHaveBeenCalled();
    expect(storage.list).not.toHaveBeenCalled();
  });
});
