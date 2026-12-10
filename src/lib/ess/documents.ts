import { payroll } from "@/lib/payroll-client";
import { documentsBucket, isStagedWorkflow, WorkflowError, type WorkflowRequest } from "./workflow";

export const documentAccept = ".pdf,.jpg,.jpeg,.png,.docx";
const documentTypes = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);

export function documentFileError(file: Pick<File, "name" | "size" | "type">) {
  if (!file.name || !file.size || file.size > 5_242_880 || !documentTypes.has(file.type)) {
    return "Choose a PDF, JPEG, PNG or DOCX up to 5 MB.";
  }
  return null;
}

export type DocumentRequest = Pick<WorkflowRequest, "id" | "client_id" | "employee_id">;

export function workflowDocumentPath(request: DocumentRequest, fileName: string, id: string = crypto.randomUUID()) {
  const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, "_") || "document";
  return `${request.client_id}/${request.employee_id}/${request.id}/${id}-${safeName}`;
}

/** Keeps the same path on retry so an ambiguous upload can be confirmed without overwriting or duplicating it. */
export async function uploadWorkflowDocument(request: DocumentRequest, file: File, path = workflowDocumentPath(request, file.name)) {
  if (!isStagedWorkflow()) throw new WorkflowError("Document uploads are not enabled here.", 400);
  const invalid = documentFileError(file);
  if (invalid) throw new WorkflowError(invalid, 400);
  const bucket = payroll.storage.from(documentsBucket);
  const uploaded = await bucket.upload(path, file, { upsert: false });
  if (!uploaded.error) return path;

  const prefix = path.slice(0, path.lastIndexOf("/"));
  const name = path.slice(path.lastIndexOf("/") + 1);
  const existing = await bucket.list(prefix);
  if (!existing.error && existing.data.some((item) => item.name === name)) return path;
  throw new WorkflowError("Document upload was not confirmed. Retry the same file.");
}
