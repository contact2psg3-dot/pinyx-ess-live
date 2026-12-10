import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { requireReportingManager, hasLeaveOverlap, leaveDays, requestKindForScreen } from "@/lib/payroll-rules";
import { submitEssRequest, useEmployee, useRequests } from "@/lib/ess/payroll-data";
import { isDefiniteWorkflowRejection, isStagedWorkflow, useWorkflowRequests, workflowCall, workflowQueryKey } from "@/lib/ess/workflow";
import { documentAccept, documentFileError, uploadWorkflowDocument } from "@/lib/ess/documents";
import type { WorkflowRequest } from "@/lib/ess/workflow";
import { expenseClaimPayload, overtimePayload } from "@/lib/ess/request-payloads";

export const fieldClass = "w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-ring/30";

type Fields = {
  date: string;
  to: string;
  duration: string;
  type: string;
  reason: string;
  fy: string;
  sec80c: string;
  sec80d: string;
  rent: string;
  home_loan: string;
  in_time: string;
  out_time: string;
  amount: string;
  hours: string;
  destination: string;
};
const today = () => new Date().toISOString().slice(0, 10);
const expenseCategories = ["Travel", "Food", "Mobile", "Medical", "Other"];

type RequestKind = "Leave" | "Attendance" | "Expense claim" | "Travel" | "Overtime" | "Tax declaration";

export function RequestForm({ kind, onDone }: { kind: RequestKind; onDone?: () => void }) {
  const account = useEmployee();
  const staged = isStagedWorkflow();
  // Only leave submission needs history for its overlap check; other forms can open and submit immediately.
  const needsRequestHistory = staged && kind === "Leave";
  const capability = useWorkflowRequests(needsRequestHistory);
  const requests = useRequests(kind === "Leave" && !staged);
  const expense = kind === "Expense claim" || kind === "Travel";
  const overtime = kind === "Overtime";
  const query = useQueryClient();
  const [fields, setFields] = useState<Fields>(() => ({
    date: today(),
    to: today(),
    duration: "Full day",
    type: expense ? "Travel" : kind === "Attendance" ? "P" : kind === "Leave" ? "CL" : kind === "Tax declaration" ? "New" : "General",
    reason: "",
    fy: String(new Date().getFullYear()),
    sec80c: "0",
    sec80d: "0",
    rent: "0",
    home_loan: "0",
    in_time: "",
    out_time: "",
    amount: "",
    hours: "",
    destination: "",
  }));
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const pending = useRef<{ id: string; kind: string; payload: Record<string, unknown> } | null>(null);
  const put = (key: keyof Fields, value: string) => setFields((previous) => ({ ...previous, [key]: value }));
  const days = leaveDays(fields.date ?? "", fields.to ?? "", fields.duration === "Half day");

  async function submit() {
    if (needsRequestHistory && !capability.data) throw new Error(capability.error?.message ?? "The Payroll request workflow is not ready.");
    requireReportingManager(account.data?.employee);
    if (pending.current) {
      const { id, kind: requestKind, payload } = pending.current;
      await workflowCall({ method: "submit", kind: requestKind, request_id: id, payload });
      pending.current = null;
      return;
    }
    const employee = account.data?.employee;
    if (!employee) throw new Error("Your employee profile is still loading.");
    const reason = fields.reason?.trim() ?? "";
    if (!reason && kind !== "Tax declaration") throw new Error("Please enter a reason or description.");
    let payload: Record<string, unknown>;
    if (kind === "Leave") {
      if (!days || (fields.duration === "Half day" && fields.date !== fields.to)) throw new Error("Choose valid dates. Half-day leave requires a single date.");
      if (hasLeaveOverlap((staged ? capability.data?.filter((row) => row.is_own) : requests.data) ?? [], fields.date, fields.to)) throw new Error("You already have a leave request for these dates.");
      payload = { kind: fields.type, from: fields.date, to: fields.to, half_day: fields.duration === "Half day", days, reason };
      if (staged && (days > 62 || (fields.duration === "Half day" && fields.type === "CO"))) throw new Error("Choose up to 62 days. Half-day leave is available only for CL, SL or EL.");
    } else if (kind === "Attendance") {
      if (!fields.date || !fields.type) throw new Error("Choose a date and attendance status.");
      payload = { day: fields.date, status: fields.type, in_time: fields.in_time || (staged ? "" : null), out_time: fields.out_time || (staged ? "" : null), reason };
    } else if (staged && kind === "Travel") {
      const amount = Number(fields.amount);
      if (!fields.destination.trim() || !Number.isFinite(amount) || amount <= 0 || amount > 10_000_000) throw new Error("Enter a destination and a valid claim amount.");
      payload = { date: fields.date, destination: fields.destination.trim(), amount, reason };
    } else if (expense) {
      payload = expenseClaimPayload(fields.date, fields.type, fields.amount, reason);
    } else if (overtime) {
      payload = overtimePayload(fields.date, fields.hours, reason);
    } else if (kind === "Tax declaration") {
      payload = {
        fy: Number(fields.fy), regime: fields.type, sec80c: Number(fields.sec80c || 0),
        sec80d: Number(fields.sec80d || 0), rent: Number(fields.rent || 0),
        home_loan: Number(fields.home_loan || 0), note: reason,
      };
    } else {
      throw new Error("This request type is not connected yet.");
    }
    const requestKind = staged && kind === "Travel" ? "travel" : requestKindForScreen(kind);
    if (staged) {
      if (expense && receipt) {
        const invalid = documentFileError(receipt);
        if (invalid) throw new Error(invalid);
        // A receipt routes the claim to the reporting manager, then HR, in Payroll.
        payload = { ...payload, has_document: true };
      }
      const id = crypto.randomUUID();
      pending.current = { id, kind: requestKind, payload };
      const saved = await workflowCall<WorkflowRequest>({ method: "submit", kind: requestKind, request_id: id, payload });
      pending.current = null;
      if (expense && receipt) {
        try { await uploadWorkflowDocument(saved, receipt); }
        catch { toast.error("Claim sent, but the receipt didn't upload. Attach it again from My requests."); }
        setReceipt(null);
      }
    } else {
      await submitEssRequest(employee, requestKind, payload);
    }
  }

  return (
    <form className="space-y-5" onSubmit={async (event) => {
      event.preventDefault();
      if (lock.current) return;
      lock.current = true; setBusy(true); setError("");
      try {
        await submit();
        toast.success("Request sent for approval");
        await Promise.all([query.invalidateQueries({ queryKey: ["payroll-requests", account.data?.employee.id] }), query.invalidateQueries({ queryKey: workflowQueryKey })]);
        onDone?.();
      } catch (cause) {
        if (isDefiniteWorkflowRejection(cause)) pending.current = null;
        setError(cause instanceof Error ? cause.message : "Request could not be submitted.");
      } finally { lock.current = false; setBusy(false); }
    }}>
      <fieldset disabled={busy || Boolean(pending.current)} className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        {!overtime && !(staged && kind === "Travel") && <label className="space-y-2 text-sm">{kind === "Leave" ? "Leave type" : kind === "Attendance" ? "Requested status" : kind === "Tax declaration" ? "Tax regime" : "Category"}
          <select aria-label="Category" className={fieldClass} value={fields.type} onChange={(event) => put("type", event.target.value)}>
            {(expense ? (kind === "Travel" ? ["Travel"] : expenseCategories).map((category) => [category, category]) : kind === "Leave" ? [["CL", "Casual leave"], ["SL", "Sick leave"], ["EL", "Earned leave"], ["CO", "Compensatory off"]] : kind === "Attendance" ? [["P", "Present"], ["HD", "Half day"], ["WO", "Weekly off"]] : kind === "Tax declaration" ? [["New", "New regime"], ["Old", "Old regime"]] : [["General", "General"], ["Personal", "Personal"], ["Contact", "Contact"], ["Bank", "Bank"]]).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>}
        {kind !== "Tax declaration" && <label className="space-y-2 text-sm">{kind === "Travel" ? "Travel expense date" : expense ? "Bill date" : kind === "Leave" ? "From date" : "Date"}<input required type="date" className={fieldClass} value={fields.date} onChange={(event) => put("date", event.target.value)} /></label>}
        {expense && <label className="space-y-2 text-sm">Amount (₹)<input required type="number" min="0.01" max={staged ? 10_000_000 : undefined} step="0.01" className={fieldClass} value={fields.amount} onChange={(event) => put("amount", event.target.value)} /></label>}
        {staged && kind === "Travel" && <label className="space-y-2 text-sm">Destination<input required maxLength={200} className={fieldClass} value={fields.destination} onChange={(event) => put("destination", event.target.value)} /></label>}
        {overtime && <label className="space-y-2 text-sm">Overtime hours<input required type="number" min={staged ? 0.5 : 0.01} max="16" step="any" className={fieldClass} value={fields.hours} onChange={(event) => put("hours", event.target.value)} /></label>}
        {kind === "Leave" && <>
          <label className="space-y-2 text-sm">To date<input aria-label="To date" required type="date" className={fieldClass} value={fields.to} min={fields.date} onChange={(event) => put("to", event.target.value)} /></label>
          <label className="space-y-2 text-sm">Duration<select aria-label="Duration" className={fieldClass} value={fields.duration} onChange={(event) => put("duration", event.target.value)}><option>Full day</option><option>Half day</option></select></label>
          <p className="text-sm text-primary">{days} day(s) requested</p>
        </>}
        {kind === "Attendance" && <>
          <label className="space-y-2 text-sm">Correct in time<input aria-label="Correct in time" type="time" className={fieldClass} value={fields.in_time} onChange={(event) => put("in_time", event.target.value)} /></label>
          <label className="space-y-2 text-sm">Correct out time<input aria-label="Correct out time" type="time" className={fieldClass} value={fields.out_time} onChange={(event) => put("out_time", event.target.value)} /></label>
        </>}
        {kind === "Tax declaration" && <>
          <label className="space-y-2 text-sm">Financial year starting<input aria-label="Financial year starting" required type="number" min="2000" max="2100" className={fieldClass} value={fields.fy} onChange={(event) => put("fy", event.target.value)} /></label>
          {([["sec80c", "80C deductions (₹)"], ["sec80d", "80D medical insurance (₹)"], ["rent", "Yearly rent (₹)"], ["home_loan", "Home loan interest (₹)"]] as const).map(([key, label]) => <label key={key} className="space-y-2 text-sm">{label}<input aria-label={label} type="number" min="0" step="1" className={fieldClass} value={fields[key]} onChange={(event) => put(key, event.target.value)} /></label>)}
        </>}
      </div>
      <label className="block space-y-2 text-sm">{kind === "Tax declaration" ? "Note" : "Reason / description"}<textarea aria-label={kind === "Tax declaration" ? "Note" : "Reason"} required={kind !== "Tax declaration"} rows={3} maxLength={staged ? 2000 : undefined} className={fieldClass} value={fields.reason} onChange={(event) => put("reason", event.target.value)} /></label>
      {staged && expense && <label className="block space-y-2 text-sm">Receipt (optional)<input type="file" accept={documentAccept} className={fieldClass} onChange={(event) => setReceipt(event.target.files?.[0] ?? null)} /><span className="block text-xs text-muted-foreground">PDF, JPEG, PNG or DOCX · maximum 5 MB · goes to your manager, then HR</span></label>}
      </fieldset>
      {needsRequestHistory && capability.error && <p role="alert" className="text-sm text-destructive">{capability.error.message}</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex justify-end gap-3"><Button type="button" variant="outline" onClick={onDone} disabled={busy || Boolean(pending.current)}>Cancel</Button><Button type="submit" disabled={busy || account.isPending || (needsRequestHistory && !capability.data)}>{busy ? "Submitting…" : pending.current ? "Retry same request" : "Submit for approval"}</Button></div>
    </form>
  );
}

export function RequestDialog({ kind, open, onClose }: { kind: RequestKind | ""; open: boolean; onClose: () => void }) {
  return <Dialog open={open && Boolean(kind)} onOpenChange={(value) => { if (!value) onClose(); }}><DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto"><DialogTitle>{kind === "Attendance" ? "Attendance regularization" : `${kind} request`}</DialogTitle><DialogDescription>{kind === "Tax declaration" ? "Your request goes to authorised HR/admin in Payroll." : isStagedWorkflow() ? "Your request is sent to the reviewer assigned by Payroll." : "Your reporting manager can review this request in ESS; authorised HR/admin can also review it in Payroll."}</DialogDescription>{kind && <RequestForm key={kind} kind={kind} onDone={onClose} />}</DialogContent></Dialog>;
}
