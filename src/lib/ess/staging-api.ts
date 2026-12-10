// Copied from Pinyx Payroll's confirmed ESS workflow contract (snapshot c5c049f4, src/lib/ess-workflow.ts).
// Used only by this draft's same-origin staging route; production ESS never calls it.
import { z } from "zod";
export const requestKinds = ["leave", "regularise", "reimbursement", "travel", "onboarding", "hr_document", "resignation", "exit", "it_declaration", "overtime"] as const;
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((v) => !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v, "Invalid date");
const reason = z.string().trim().min(1).max(2000);
const basic = z.object({ reason });
const checklist = z.record(z.string(), z.enum(["Y", "N", "NA"]));
export const requestPayload = {
  leave: basic.extend({ kind: z.enum(["CL", "SL", "EL", "CO"]), from: date, to: date, half_day: z.boolean().optional(), days: z.number().nonnegative().optional() })
    .refine((v) => v.to >= v.from && (Date.parse(v.to) - Date.parse(v.from)) / 86400000 <= 61, "Valid leave dates required")
    .refine((v) => !v.half_day || (v.from === v.to && v.kind !== "CO"), "Half-day leave must be a single CL, SL or EL day"),
  regularise: basic.extend({ day: date, status: z.enum(["P", "HD", "WO"]), in_time: z.string().regex(/^\d{2}:\d{2}$/).or(z.literal("")).optional(), out_time: z.string().regex(/^\d{2}:\d{2}$/).or(z.literal("")).optional() }),
  reimbursement: z.object({ date, amount: z.coerce.number().positive().max(10000000), reason: reason.optional(), note: reason.optional(), category: z.string().max(100).optional() }).refine((v) => Boolean(v.reason || v.note), "Reason required"),
  travel: basic.extend({ date, amount: z.coerce.number().positive().max(10000000), destination: z.string().trim().min(1).max(200) }),
  onboarding: basic.extend({ checklist }),
  hr_document: basic.extend({ document_type: z.string().trim().min(1).max(100) }),
  resignation: basic.extend({ exit_date: date }),
  exit: basic.extend({ exit_date: date }),
  it_declaration: z.record(z.string(), z.union([z.string().max(2000), z.number()])),
  overtime: basic.extend({ date, hours: z.coerce.number().min(0.5).max(16) }),
};
export const essMethod = z.discriminatedUnion("method", [
  z.object({ method: z.literal("submit"), request_id: z.string().uuid(), kind: z.enum(requestKinds), payload: z.record(z.string(), z.unknown()) }),
  z.object({ method: z.literal("list"), company: z.string().uuid().optional(), offset: z.number().int().min(0).max(1000000).default(0) }),
  z.object({ method: z.literal("receivers"), request_id: z.string().uuid() }),
  z.object({ method: z.literal("decision"), request_id: z.string().uuid(), revision: z.number().int().nonnegative(), action: z.enum(["approve", "reject", "forward", "route"]), note: z.string().max(2000).default(""), receiver: z.string().uuid().optional() }),
]);
export function validateEssMethod(input: unknown) {
  const parsed = essMethod.parse(input);
  if (parsed.method === "submit") return { ...parsed, payload: requestPayload[parsed.kind].parse(parsed.payload) };
  if (parsed.method === "decision" && parsed.action === "reject" && !parsed.note.trim()) throw new Error("Rejection reason required");
  return parsed;
}
export const safeWorkflowErrors = new Set(["Travel destination required", "Valid overtime date, hours and reason required", "Employee access required", "Request ID required", "Request ID already used", "Request not found", "Use legacy request decisions", "Request changed; refresh and try again", "Decision reason too long", "Assign a reporting manager first", "No request approval access", "This request cannot be forwarded", "Select an authorised company approver", "Forward this claim for final approval", "Rejection reason required", "Invalid request action", "Invalid request fields", "Reason required", "Document type required", "Valid exit date required", "Invalid checklist", "Claim date, amount and reason required", "Correction date, status and reason required", "Valid leave dates, type and reason required (maximum 62 days)", "Half-day leave must be a single CL, SL or EL day", "An overlapping leave request already exists"]);
export function errorStatus(message: string) {
  return message === "Request not found" ? 404 : message === "No request approval access" || message === "Employee access required" ? 403 : message === "Request changed; refresh and try again" ? 409 : 400;
}

/** Only this project's draft previews and the local sandbox may use the staging route; production hosts stay inactive. */
export function isDraftStagingHost(host: string) {
  return host === "localhost" || host === "127.0.0.1" ||
    /^id-preview-\d+--a8e3da9c-6670-4b9d-8a38-dcddd0d7ad08\.lovable\.app$/.test(host) ||
    /^a8e3da9c-6670-4b9d-8a38-dcddd0d7ad08-thr_[a-z0-9]+\.lovableproject\.com$/.test(host);
}

/** CORS mirrors Payroll's shape but only for draft-preview origins; any other origin gets no access headers. */
export function stagingCorsHeaders(origin: string | null): Record<string, string> {
  const headers: Record<string, string> = { Vary: "Origin", "Cache-Control": "no-store" };
  let host = "";
  try { const url = origin ? new URL(origin) : null; host = url && (url.protocol === "https:" || url.hostname === "localhost") ? url.hostname : ""; } catch { host = ""; }
  if (origin && host && isDraftStagingHost(host)) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Methods"] = "POST, OPTIONS";
    headers["Access-Control-Allow-Headers"] = "authorization, content-type";
    headers["Access-Control-Max-Age"] = "600";
  }
  return headers;
}
