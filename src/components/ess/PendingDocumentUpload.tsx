import { useEmployee } from "@/lib/ess/payroll-data";
import { requireReportingManager } from "@/lib/payroll-rules";
import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { documentAccept, documentFileError, uploadWorkflowDocument, workflowDocumentPath } from "@/lib/ess/documents";
import { isDefiniteWorkflowRejection, isStagedWorkflow, workflowCall, workflowQueryKey, WorkflowError, type WorkflowRequest } from "@/lib/ess/workflow";

const field = "w-full rounded-md border border-input bg-background px-3 py-2 text-sm";

type PendingUpload = {
  id: string;
  payload: Record<string, unknown>;
  file: File;
  path?: string;
  requestCreated: boolean;
};

export function PendingDocumentUpload({ documentTypes }: { documentTypes: readonly string[] }) {
  const query = useQueryClient();
  const account = useEmployee();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [requestCreated, setRequestCreated] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const pending = useRef<PendingUpload | null>(null);
  const lock = useRef(false);

  if (!isStagedWorkflow()) return null;
  if (!documentTypes.length) return <p className="text-sm text-muted-foreground">No pending joining documents need upload.</p>;

  return <form className="space-y-4" onSubmit={async (event) => {
    event.preventDefault();
    if (lock.current) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    try { requireReportingManager(account.data?.employee); } catch (cause) { setError((cause as Error).message); return; }
    let draft = pending.current;
    if (!draft) {
      const documentType = String(values.get("document_type") ?? "").trim();
      const file = selectedFile;
      if (!documentTypes.includes(documentType)) { setError("Choose the pending document type."); return; }
      if (!file) { setError("Choose a document to upload."); return; }
      const invalid = documentFileError(file);
      if (invalid) { setError(invalid); return; }
      const note = String(values.get("reason") ?? "").trim();
      draft = {
        id: crypto.randomUUID(),
        payload: {
          document_type: documentType,
          reason: note || `${documentType} submitted for verification.`,
        },
        file,
        requestCreated: false,
      };
      pending.current = draft;
    }

    lock.current = true;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const saved = await workflowCall<WorkflowRequest>({ method: "submit", kind: "hr_document", request_id: draft.id, payload: draft.payload });
      if (saved.id !== draft.id || !saved.client_id || !saved.employee_id) {
        throw new WorkflowError("Payroll did not confirm this document request. Check My requests before retrying.");
      }
      if (saved.status !== "Pending" || saved.revision !== 0) {
        throw new WorkflowError("This request is no longer accepting document uploads.", 400);
      }
      draft.requestCreated = true;
      setRequestCreated(true);
      draft.path ??= workflowDocumentPath(saved, draft.file.name);
      await uploadWorkflowDocument(saved, draft.file, draft.path);
      pending.current = null;
      setRequestCreated(false);
      setSelectedFile(null);
      form.reset();
      setMessage("Document uploaded and sent to your reporting manager, then HR, for review.");
      await query.invalidateQueries({ queryKey: workflowQueryKey });
    } catch (cause) {
      if (isDefiniteWorkflowRejection(cause)) {
        pending.current = null;
        setRequestCreated(false);
      }
      const detail = cause instanceof Error ? cause.message : "Document could not be uploaded.";
      setError(draft.requestCreated ? `Request saved. ${detail}` : detail);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }}>
    <fieldset className="space-y-4" disabled={busy || Boolean(pending.current)}>
      <label className="block text-sm">Pending document
        <select className={field} name="document_type" required defaultValue="">
          <option value="" disabled>Select document</option>
          {documentTypes.map((name) => <option key={name} value={name}>{name}</option>)}
        </select>
      </label>
      <label className="block text-sm">Document file
        <input className={field} name="document" type="file" accept={documentAccept} required onChange={(event) => setSelectedFile(event.target.files?.[0] ?? null)} />
        <span className="mt-1 block text-xs text-muted-foreground">PDF, JPEG, PNG or DOCX · maximum 5 MB</span>
      </label>
      <label className="block text-sm">Note for reviewers (optional)
        <textarea className={field} name="reason" maxLength={2000} placeholder="Add any useful detail for verification" />
      </label>
    </fieldset>
    <p className="text-xs text-muted-foreground">Your file stays private in Payroll and is available only to you, your reporting manager and authorised HR. Your manager reviews it first, then HR verifies it before the checklist status changes.</p>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {message && <p role="status" className="text-sm">{message} <a className="underline" href="/requests">View requests</a></p>}
    {pending.current && <p className="text-xs text-muted-foreground">Keep this page open to retry with the same request and file.</p>}
    <Button type="submit" disabled={busy}>{busy ? "Uploading…" : pending.current ? requestCreated ? "Retry document upload" : "Retry same request" : "Upload and send for review"}</Button>
  </form>;
}
