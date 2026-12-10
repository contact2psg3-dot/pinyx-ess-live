import { useEmployee } from "@/lib/ess/payroll-data";
import { requireReportingManager } from "@/lib/payroll-rules";
import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { payroll } from "@/lib/payroll-client";
import { useEssAuth } from "@/lib/ess/auth-context";
import { joiningDocuments } from "@/lib/ess/lifecycle";
import { confirmsWorkflowDecision, documentsBucket, isDefiniteWorkflowRejection, isStagedWorkflow, workflowCall, workflowDecisionFor, workflowQueryKey, type LifecycleRequestKind, type Receiver, type WorkflowRequest } from "@/lib/ess/workflow";
import { documentAccept, documentFileError, uploadWorkflowDocument, workflowDocumentPath } from "@/lib/ess/documents";

const field = "w-full rounded-md border border-input bg-background px-3 py-2 text-sm";
const labels = { onboarding: "Onboarding update", hr_document: "HR document", resignation: "Resignation", exit: "Exit" };

export function LifecycleRequestForm({ kinds }: { kinds: readonly LifecycleRequestKind[] }) {
  const query = useQueryClient();
  const account = useEmployee();
  const [kind, setKind] = useState(kinds[0] ?? "onboarding");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const pending = useRef<{ id: string; payload: Record<string, unknown> } | null>(null);
  const lock = useRef(false);
  if (!isStagedWorkflow()) return null;
  return <form className="space-y-4" onSubmit={async (event) => {
    event.preventDefault();
    if (lock.current) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    const reason = String(values.get("reason") ?? "").trim();
    try { requireReportingManager(account.data?.employee); } catch (cause) { setError((cause as Error).message); return; }
    if (!pending.current && !reason) { setError("Enter a reason."); return; }
    const payload: Record<string, unknown> = { reason };
    if (kind === "hr_document") payload["document_type"] = String(values.get("document_type") ?? "").trim();
    if (kind === "resignation" || kind === "exit") payload["exit_date"] = values.get("exit_date");
    const attached = values.get("document");
    const file = attached instanceof File && attached.size ? attached : null;
    if (file) { const invalid = documentFileError(file); if (invalid) { setError(invalid); return; } }
    if (kind === "onboarding") {
      const checklist = Object.fromEntries(joiningDocuments.flatMap((name) => {
        const value = values.get(name);
        return value ? [[name, value]] : [];
      }));
      if (!pending.current && !Object.keys(checklist).length) { setError("Choose at least one checklist item to update."); return; }
      payload["checklist"] = checklist;
    }
    lock.current = true; setBusy(true); setError(""); setMessage("");
    const submission = pending.current ?? { id: crypto.randomUUID(), payload };
    pending.current = submission;
    try {
      const saved = await workflowCall<WorkflowRequest>({ method: "submit", kind, request_id: submission.id, payload: submission.payload });
      pending.current = null; form.reset();
      if (file) {
        try { await uploadWorkflowDocument(saved, file); }
        catch { setError("Request sent, but the document didn't upload. Attach it again from My requests."); }
      }
      setMessage("Request sent to your reporting manager, then HR.");
      await query.invalidateQueries({ queryKey: workflowQueryKey });
    } catch (cause) {
      if (isDefiniteWorkflowRejection(cause)) pending.current = null;
      setError(cause instanceof Error ? cause.message : "Request could not be submitted.");
    } finally { lock.current = false; setBusy(false); }
  }}>
    <fieldset className="space-y-4" disabled={busy || Boolean(pending.current)}>
      {kinds.length > 1 && <label className="block text-sm">Request type<select className={field} value={kind} onChange={(event) => setKind(event.target.value as LifecycleRequestKind)}>{kinds.map((item) => <option key={item} value={item}>{labels[item]}</option>)}</select></label>}
      {kind === "hr_document" && <label className="block text-sm">Document type<input className={field} name="document_type" required maxLength={100} /></label>}
      {(kind === "resignation" || kind === "exit") && <label className="block text-sm">Proposed last working date<input className={field} name="exit_date" type="date" required /></label>}
      {kind === "onboarding" && <div className="grid gap-2 sm:grid-cols-2">{joiningDocuments.map((name) => <label className="block text-sm" key={name}>{name}<select className={field} name={name} defaultValue=""><option value="">No change</option><option value="Y">Submitted</option><option value="N">Not submitted</option><option value="NA">Not applicable</option></select></label>)}</div>}
      <label className="block text-sm">Reason<textarea className={field} name="reason" required maxLength={2000} /></label>
      {(kind === "resignation" || kind === "exit" || kind === "hr_document") && <label className="block text-sm">Supporting document (optional)<input className={field} name="document" type="file" accept={documentAccept} /><span className="mt-1 block text-xs text-muted-foreground">PDF, JPEG, PNG or DOCX · maximum 5 MB</span></label>}
    </fieldset>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {message && <p role="status" className="text-sm">{message} <a className="underline" href="/requests">View requests</a></p>}
    <Button type="submit" disabled={busy}>{busy ? "Submitting…" : pending.current ? "Retry same request" : "Submit for approval"}</Button>
  </form>;
}

export function WorkflowDecision({ request, onDone }: { request: WorkflowRequest; onDone: (approved: boolean) => Promise<void> }) {
  const action = workflowDecisionFor(request);
  const [receiver, setReceiver] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const { user } = useEssAuth();
  const receivers = useQuery({ queryKey: ["payroll-workflow-receivers", user?.id, request.id, request.revision], enabled: Boolean(user && action === "forward"), retry: false, queryFn: () => workflowCall<Receiver[]>({ method: "receivers", request_id: request.id }) });
  if (!action) return null;
  const validReceiver = receivers.data?.some((item) => item.user_id === receiver) ?? false;
  async function decide(next: "approve" | "reject" | "forward") {
    if (lock.current || (next === "reject" && !note.trim()) || (next === "forward" && !validReceiver)) return;
    lock.current = true; setBusy(true); setError("");
    try {
      const saved = await workflowCall<WorkflowRequest>({ method: "decision", request_id: request.id, revision: request.revision, action: next, note: note.trim(), ...(next === "forward" ? { receiver } : {}) });
      if (!confirmsWorkflowDecision(saved, request, next, receiver)) {
        throw new Error("Payroll did not confirm this action. Check the current status before retrying.");
      }
      await onDone(saved.status === "Approved");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Decision could not be saved.");
      await onDone(false);
    } finally { lock.current = false; setBusy(false); }
  }
  return <div className="space-y-3">
    <label className="block text-sm">Decision note<textarea className={field} value={note} maxLength={2000} disabled={busy} onChange={(event) => setNote(event.target.value)} /></label>
    {action === "forward" && <label className="block text-sm">Forward to<select className={field} value={receiver} disabled={busy || !receivers.data?.length} onChange={(event) => setReceiver(event.target.value)}><option value="">Select an authorised approver</option>{receivers.data?.map((item) => <option key={`${item.user_id}-${item.role}`} value={item.user_id}>{item.name} · {item.role === "ACCOUNTS" ? "Accounts" : "HR/Admin Level 3"}</option>)}</select></label>}
    {receivers.error && <p role="alert">{receivers.error.message}</p>}
    {receivers.data?.length === 0 && <p>No eligible approvers are assigned in Payroll.</p>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <div className="flex flex-wrap gap-2"><Button disabled={busy || (action === "forward" && !validReceiver)} onClick={() => void decide(action)}>{action === "forward" ? "Forward for final decision" : "Approve"}</Button><Button variant="destructive" disabled={busy || !note.trim()} onClick={() => void decide("reject")}>Reject</Button></div>
  </div>;
}

export function WorkflowDocuments({ request }: { request: WorkflowRequest }) {
  const { user } = useEssAuth();
  const query = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [retryReady, setRetryReady] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef<{ file: File; path: string } | null>(null);
  const lock = useRef(false);
  const prefix = `${request.client_id}/${request.employee_id}/${request.id}`;
  const bucket = payroll.storage.from(documentsBucket);
  const key = ["payroll-workflow-documents", user?.id, prefix];
  const files = useQuery({ queryKey: key, enabled: Boolean(user && isStagedWorkflow()), retry: false, queryFn: async () => {
    const result = await bucket.list(prefix);
    if (result.error) throw new Error("Documents could not be loaded.");
    return result.data;
  } });

  async function attach(file?: File) {
    if (lock.current || !isStagedWorkflow() || (!pending.current && !file)) return;
    const draft = pending.current ?? { file: file!, path: workflowDocumentPath(request, file!.name) };
    pending.current = draft;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await uploadWorkflowDocument(request, draft.file, draft.path);
      pending.current = null;
      setRetryReady(false);
      await query.invalidateQueries({ queryKey: key });
    } catch (cause) {
      if (isDefiniteWorkflowRejection(cause)) {
        pending.current = null;
        setRetryReady(false);
      } else {
        setRetryReady(true);
      }
      setError(cause instanceof Error ? cause.message : "Document was not confirmed. Check the file list before retrying.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return <div className="space-y-2">
    {request.is_own && request.status === "Pending" && request.revision === 0 && (retryReady ?
      <Button type="button" variant="outline" disabled={busy} onClick={() => void attach()}>{busy ? "Uploading…" : "Retry document upload"}</Button> :
      <label className="block text-sm">Attach private document<input className={field} type="file" accept={documentAccept} disabled={busy} onChange={(event) => {
        const file = event.target.files?.[0];
        event.target.value = "";
        void attach(file);
      }} /></label>)}
    {(error || files.error) && <p role="alert" className="text-sm text-destructive">{error || files.error?.message}</p>}
    {files.isPending && <p role="status" className="text-sm text-muted-foreground">Loading documents…</p>}
    {files.data?.map((file) => <Button key={file.name} variant="outline" className="max-w-full whitespace-normal break-all" onClick={async () => {
      if (!isStagedWorkflow()) return;
      const result = await bucket.download(`${prefix}/${file.name}`);
      if (result.error) { setError("Document could not be downloaded."); return; }
      const url = URL.createObjectURL(result.data);
      const link = document.createElement("a"); link.href = url; link.download = file.name.replace(/^[a-f0-9-]{36}-/, ""); link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }}>{file.name.replace(/^[a-f0-9-]{36}-/, "")}</Button>)}
  </div>;
}
