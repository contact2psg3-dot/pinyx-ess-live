import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Paperclip, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { documentAccept, documentFileError } from "@/lib/ess/documents";
import { formatDate, useEmployee } from "@/lib/ess/payroll-data";
import { createTicket, replyTicket, ticketCategories, ticketsKey, ticketStatusLabel, useHolidays, useTickets, type Ticket } from "@/lib/ess/helpdesk";
import { Card, Empty, ErrorState, LoadingState, Shell, Status } from "./Shell";
import { fieldClass } from "./RequestForm";

export function HolidaysModule() {
  const [year, setYear] = useState(() => new Date().getFullYear());
  const holidays = useHolidays(year);
  const today = new Date().toLocaleDateString("sv-SE");
  const list = holidays.data ?? [];
  const next = list.find((h) => h.date >= today);
  return <Shell title="Holiday calendar">
    <div className="flex items-center justify-between gap-3">
      <Button variant="outline" size="icon" aria-label="Previous year" onClick={() => setYear(year - 1)}><ChevronLeft /></Button>
      <h2 className="text-lg font-semibold">{year}</h2>
      <Button variant="outline" size="icon" aria-label="Next year" onClick={() => setYear(year + 1)}><ChevronRight /></Button>
    </div>
    {holidays.isPending && <LoadingState label="Loading holidays…" />}
    {holidays.error && <ErrorState error={holidays.error} />}
    {holidays.data && <>
      {next && <Card><p className="text-xs text-muted-foreground">Next holiday</p><p className="mt-1 text-xl font-semibold">{next.name}</p><p className="text-sm text-muted-foreground">{formatDate(next.date)} · {new Date(next.date).toLocaleDateString("en-IN", { weekday: "long" })}</p></Card>}
      <Card title={`Holidays in ${year}`}>{list.length ? <ul className="divide-y">{list.map((h) => <li key={h.id ?? h.date + h.name} className={`grid grid-cols-[minmax(0,1fr)_auto] gap-3 py-3 ${h.date < today ? "opacity-60" : ""}`}>
        <div className="min-w-0"><p className="break-words text-sm font-semibold">{h.name}</p><p className="text-xs text-muted-foreground">{formatDate(h.date)} · {new Date(h.date).toLocaleDateString("en-IN", { weekday: "short" })}{h.branch ? ` · ${h.branch}` : ""}</p></div>
        {h.type && <Status>{h.type}</Status>}
      </li>)}</ul> : <Empty>HR has not added holidays for {year} yet.</Empty>}</Card>
    </>}
  </Shell>;
}

export function HelpdeskModule() {
  const tickets = useTickets();
  const [open, setOpen] = useState(false);
  return <Shell title="HR helpdesk">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-muted-foreground">Ask HR about payroll, leave, attendance or anything else.</p>
      <Button onClick={() => setOpen(true)}><Plus />New ticket</Button>
    </div>
    {tickets.isPending && <LoadingState label="Loading your tickets…" />}
    {tickets.error && <ErrorState error={tickets.error} />}
    {tickets.data && <Card title="My tickets">{tickets.data.length ? <div className="divide-y">{tickets.data.map((t) => <TicketRow key={t.id} ticket={t} />)}</div> : <Empty>You have not raised any tickets yet.</Empty>}</Card>}
    <NewTicketDialog open={open} onOpenChange={setOpen} />
  </Shell>;
}

function TicketRow({ ticket }: { ticket: Ticket }) {
  const [expanded, setExpanded] = useState(false);
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const account = useEmployee();
  const client = useQueryClient();
  const send = async () => {
    if (!reply.trim()) return;
    setBusy(true);
    try { await replyTicket(ticket.id, reply); setReply(""); await client.invalidateQueries({ queryKey: ticketsKey(account.data?.employee.id) }); toast.success("Reply sent"); }
    catch (cause) { toast.error((cause as Error).message); }
    finally { setBusy(false); }
  };
  return <div className="py-3">
    <button type="button" className="grid w-full grid-cols-[minmax(0,1fr)_auto] gap-3 text-left" onClick={() => setExpanded(!expanded)} aria-expanded={expanded}>
      <span className="min-w-0"><span className="block break-words text-sm font-semibold">{ticket.subject}</span><span className="block text-xs text-muted-foreground">{ticket.category} · {formatDate(ticket.created_at)}{ticket.replies?.length ? ` · ${ticket.replies.length} repl${ticket.replies.length === 1 ? "y" : "ies"}` : ""}</span></span>
      <Status>{ticketStatusLabel[ticket.status] ?? ticket.status}</Status>
    </button>
    {expanded && <div className="mt-3 space-y-3">
      <p className="whitespace-pre-wrap rounded-md bg-muted p-3 text-sm">{ticket.message}</p>
      {ticket.attachment_name && <p className="flex items-center gap-1 text-xs text-muted-foreground"><Paperclip className="size-3" />{ticket.attachment_name}</p>}
      {ticket.replies?.map((r) => { const hr = r.author === "hr"; return <div key={r.id} className={`rounded-md border p-3 text-sm ${hr ? "border-primary/30 bg-secondary" : ""}`}><p className="mb-1 text-xs text-muted-foreground">{hr ? "HR" : "You"} · {formatDate(r.created_at)}</p><p className="whitespace-pre-wrap">{r.message}</p></div>; })}
      {ticket.status !== "closed" ? <div className="space-y-2"><textarea className={fieldClass} rows={3} maxLength={4000} placeholder="Write a reply" value={reply} onChange={(e) => setReply(e.target.value)} /><Button size="sm" disabled={busy || !reply.trim()} onClick={send}>{busy ? "Sending…" : "Send reply"}</Button></div> : <p className="text-xs text-muted-foreground">This ticket is closed.</p>}
    </div>}
  </div>;
}

function NewTicketDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const account = useEmployee();
  const client = useQueryClient();
  const [category, setCategory] = useState<string>("payroll");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const employee = account.data?.employee;
    if (!employee) return;
    if (!subject.trim() || !message.trim()) { setError("Enter a subject and message."); return; }
    setBusy(true); setError(null);
    try {
      await createTicket({ clientId: employee.client_id, employeeId: employee.id, category, subject, message, file });
      await client.invalidateQueries({ queryKey: ticketsKey(employee.id) });
      toast.success("Ticket sent to HR");
      setSubject(""); setMessage(""); setFile(null); onOpenChange(false);
    } catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  };
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent>
    <DialogTitle>New helpdesk ticket</DialogTitle>
    <DialogDescription>HR will reply here.</DialogDescription>
    <form className="space-y-3" onSubmit={submit}>
      <label className="block space-y-1 text-sm">Category<select className={fieldClass} value={category} onChange={(e) => setCategory(e.target.value)}>{ticketCategories.map((c) => <option key={c} value={c}>{c === "IT" ? "IT" : c[0]!.toUpperCase() + c.slice(1)}</option>)}</select></label>
      <label className="block space-y-1 text-sm">Subject<input className={fieldClass} maxLength={200} value={subject} onChange={(e) => setSubject(e.target.value)} required /></label>
      <label className="block space-y-1 text-sm">Message<textarea className={fieldClass} rows={4} maxLength={4000} value={message} onChange={(e) => setMessage(e.target.value)} required /></label>
      <label className="block space-y-1 text-sm">Attachment (optional, PDF/JPEG/PNG/DOCX up to 5 MB)<input type="file" accept={documentAccept} className={fieldClass} onChange={(e) => { const f = e.target.files?.[0] ?? null; const bad = f ? documentFileError(f) : null; setError(bad); setFile(bad ? null : f); }} /></label>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button type="submit" disabled={busy || !account.data}>{busy ? "Sending…" : "Send to HR"}</Button>
    </form>
  </DialogContent></Dialog>;
}
