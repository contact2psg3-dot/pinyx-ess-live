import { useQuery } from "@tanstack/react-query";
import { payroll } from "@/lib/payroll-client";
import { documentFileError } from "./documents";
import { useEmployee, withLoadLimit, followEmployee } from "./payroll-data";

export type Holiday = { id?: string; date: string; name: string; type?: string | null; branch?: string | null };
export type TicketReply = { id: string; author: "hr" | "employee"; message: string; created_at: string };
export type Ticket = { id: string; category: string; subject: string; message: string; status: string; created_at: string; updated_at?: string; attachment_path?: string | null; attachment_name?: string | null; replies?: TicketReply[] | null };

export const ticketCategories = ["payroll", "leave", "attendance", "IT", "other"] as const;
export const ticketStatusLabel: Record<string, string> = { open: "Open", in_progress: "In progress", resolved: "Resolved", closed: "Closed" };

const asList = <T,>(data: unknown): T[] => (Array.isArray(data) ? (data as T[]) : []);

export function useHolidays(year: number) {
  const account = useEmployee();
  return followEmployee(useQuery({
    queryKey: ["ess-holidays", account.data?.employee.id, year],
    enabled: Boolean(account.data),
    staleTime: 5 * 60_000,
    queryFn: () => withLoadLimit((async () => {
      const result = await payroll.rpc("ess_holidays" as never, { p_year: year } as never);
      if (result.error) throw result.error;
      return asList<Holiday>(result.data).sort((a, b) => a.date.localeCompare(b.date));
    })()),
  }), account.error);
}

export const ticketsKey = (employeeId?: string) => ["ess-tickets", employeeId];

export function useTickets() {
  const account = useEmployee();
  return followEmployee(useQuery({
    queryKey: ticketsKey(account.data?.employee.id),
    enabled: Boolean(account.data),
    staleTime: 60_000,
    refetchInterval: 30_000,
    refetchOnWindowFocus: "always",
    queryFn: () => withLoadLimit((async () => {
      const result = await payroll.rpc("ess_my_tickets" as never);
      if (result.error) throw result.error;
      return asList<Ticket>(result.data);
    })()),
  }), account.error);
}

/** Payroll requires <client_id>/<employee_id>/<uuid>.<ext> in the private helpdesk bucket. */
export function helpdeskAttachmentPath(clientId: string, employeeId: string, fileName: string, id: string = crypto.randomUUID()) {
  const ext = (fileName.split(".").pop() || "").toLowerCase();
  return `${clientId}/${employeeId}/${id}.${ext}`;
}

export async function createTicket(input: { clientId: string; employeeId: string; category: string; subject: string; message: string; file?: File | null }) {
  let path: string | null = null;
  if (input.file) {
    const invalid = documentFileError(input.file);
    if (invalid) throw new Error(invalid);
    path = helpdeskAttachmentPath(input.clientId, input.employeeId, input.file.name);
    const uploaded = await payroll.storage.from("helpdesk-attachments").upload(path, input.file, { upsert: false });
    if (uploaded.error) throw new Error("Attachment could not be uploaded. Try again.");
  }
  const result = await payroll.rpc("ess_create_ticket" as never, {
    p_category: input.category, p_subject: input.subject.trim(), p_message: input.message.trim(),
    p_attachment_path: path, p_attachment_name: input.file?.name ?? null,
  } as never);
  if (result.error) throw new Error(result.error.message || "Ticket could not be created.");
  return result.data as unknown as string;
}

export async function replyTicket(ticketId: string, message: string) {
  const result = await payroll.rpc("ess_reply_ticket" as never, { p_ticket: ticketId, p_message: message.trim() } as never);
  if (result.error) throw new Error(result.error.message || "Reply could not be sent.");
}
