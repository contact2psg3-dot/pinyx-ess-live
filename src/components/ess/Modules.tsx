import { Link } from "@tanstack/react-router";
import { useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, CalendarDays, CheckCircle2, ClipboardCheck, ChevronLeft, ChevronRight, Clock3, Download, Eye, FileText, Plus, ShieldCheck, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { payroll } from "@/lib/payroll-client";
import type { Tables } from "@/integrations/supabase/types";
import type { EssRequest, Payslip } from "@/lib/payroll-types";
import { approvedTeamLeave, attendanceHours, canDecideAssignedRequest, canManagerReviewRequest, formatAttendanceTime, requestMatchesScreen } from "@/lib/payroll-rules";
import { useEssAuth } from "@/lib/ess/auth-context";
import {
  formatDate,
  formatRequestType,
  inr,
  useAttendance,
  useEmployee,
  useLeave,
  usePayrollTeam,
  usePayrollLoans,
  usePayslips,
  useOwnRequestHistory,
  useTaxDocuments,
  useTeamRequests,
} from "@/lib/ess/payroll-data";
import { StandardPayslip } from "@/lib/ess/payslip/StandardPayslip";
import { SLIP_CSS } from "@/lib/ess/payslip/slip-css";
import { loadSlipCompany, printPayslip } from "@/lib/ess/payslip/print";
import { Shell, Card, Empty, ErrorState, LoadingState, Status } from "./Shell";
import { RequestDialog, fieldClass } from "./RequestForm";
import { MobileAttendance } from "./MobileAttendance";
import { visibleGroups, workspaceGroups } from "./workspace-navigation";
import { InstallControl } from "./InstallControl";
import { LifecycleRequestForm, WorkflowDecision, WorkflowDocuments } from "./WorkflowControls";
import { PendingDocumentUpload } from "./PendingDocumentUpload";
import { hrDocumentTypes } from "@/lib/ess/lifecycle";
import { isStagedWorkflow, isVersionedWorkflow, isTravelClaim, requestActivity, requestStatus, useWorkflowRequests, workflowDecisionFor, workflowQueryKey, workflowStage } from "@/lib/ess/workflow";

type IssuedHrLetter = Tables<"hr_letters">;

function cleanFilePart(value: string) {
  return value.trim().replace(/[^\w.-]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 80) || "Letter";
}

function letterFileName(empCode: string | null | undefined, kind: string) {
  return `${cleanFilePart(empCode || "EMP")}_${cleanFilePart(kind)}.pdf`;
}

async function downloadIssuedLetterPdf(
  letter: IssuedHrLetter,
  companyName: string,
  companyAddress: string,
  empCode: string,
) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageWidth = 210;
  const marginX = 16;
  const contentWidth = pageWidth - marginX * 2;
  let y = 18;

  const sanitize = (text: string) =>
    text
      .replace(/₹/g, "Rs. ")
      .replace(/[–—]/g, "-")
      .replace(/[“”]/g, '"')
      .replace(/[‘’]/g, "'");

  const det = (typeof letter.details === "object" && letter.details !== null && !Array.isArray(letter.details) ? letter.details : {}) as Record<string, unknown>;
  const designation = typeof det["designation"] === "string" ? det["designation"] : "";
  const location = typeof det["location"] === "string" ? det["location"] : "";
  const annexure = typeof det["annexure"] === "string" ? det["annexure"] : "";

  doc.setFillColor(11, 27, 43);
  doc.rect(marginX, y - 4, contentWidth, 1.2, "F");
  y += 4;

  doc.setTextColor(11, 27, 43);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.text(sanitize(companyName || "Company"), marginX, y);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(0, 126, 130);
  doc.text("PRIVATE & CONFIDENTIAL", pageWidth - marginX, y, { align: "right" });
  y += 5;

  if (companyAddress) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(80, 95, 110);
    for (const line of doc.splitTextToSize(sanitize(companyAddress), contentWidth * 0.62) as string[]) {
      doc.text(line, marginX, y);
      y += 4;
    }
  }

  y += 2;
  doc.setDrawColor(203, 213, 225);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 5;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(30, 41, 59);
  if (letter.reference) doc.text(`Ref: ${sanitize(letter.reference)}`, marginX, y);
  doc.text(`Date: ${sanitize(letter.letter_date)}`, pageWidth - marginX, y, { align: "right" });
  y += 7;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text("To,", marginX, y);
  y += 4.5;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text(sanitize(`${letter.recipient}${empCode ? ` (${empCode})` : ""}`), marginX, y);
  y += 4.5;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  if (designation) {
    doc.text(`Designation: ${sanitize(designation)}`, marginX, y);
    y += 4.2;
  }
  if (location) {
    doc.text(`Location: ${sanitize(location)}`, marginX, y);
    y += 4.2;
  }
  y += 3;

  const subjLines = doc.splitTextToSize(`Subject: ${sanitize(letter.subject)}`, contentWidth - 6) as string[];
  const boxHeight = Math.max(8, subjLines.length * 4.8 + 3.5);
  doc.setFillColor(241, 245, 249);
  doc.rect(marginX, y - 3.5, contentWidth, boxHeight, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.8);
  doc.setTextColor(11, 27, 43);
  for (const line of subjLines) {
    doc.text(line, marginX + 3, y + 1);
    y += 4.8;
  }
  y += 4.5;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(30, 41, 59);
  doc.text(sanitize(`Dear ${letter.recipient},`), marginX, y);
  y += 6;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.8);
  doc.setTextColor(30, 41, 59);
  for (const line of doc.splitTextToSize(sanitize(letter.body), contentWidth) as string[]) {
    if (y > 272) {
      doc.addPage();
      y = 20;
    }
    doc.text(line, marginX, y);
    y += 4.7;
  }

  y += 8;
  if (y > 250) {
    doc.addPage();
    y = 22;
  }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.8);
  doc.setTextColor(11, 27, 43);
  doc.text(sanitize(`For ${companyName || "Company"}`), marginX, y);
  y += 12;
  doc.text(sanitize(letter.signatory || "Authorized Signatory"), marginX, y);

  if (annexure.trim()) {
    doc.addPage();
    y = 18;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(11, 27, 43);
    doc.text(sanitize(`${letter.kind} - Compensation Annexure (${letter.recipient})`), marginX, y);
    y += 6;
    doc.setFont("courier", "normal");
    doc.setFontSize(8.2);
    doc.setTextColor(30, 41, 59);
    for (const line of doc.splitTextToSize(sanitize(annexure), contentWidth) as string[]) {
      if (y > 276) {
        doc.addPage();
        y = 18;
      }
      doc.text(line, marginX, y);
      y += 4.1;
    }
  }

  const blob = new Blob([doc.output("arraybuffer")], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const anchor = window.document.createElement("a");
  anchor.href = url;
  anchor.download = letterFileName(empCode, letter.kind);
  window.document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function EmploymentLetters() {
  const { employeeLogin } = useEssAuth();
  const employeeId = employeeLogin?.employee_id;
  const account = useEmployee();
  const [preview, setPreview] = useState<IssuedHrLetter | null>(null);

  const letters = useQuery({
    queryKey: ["ess-issued-letters", employeeId],
    enabled: Boolean(employeeId),
    queryFn: async () => {
      const { data, error } = await payroll
        .from("hr_letters")
        .select("*")
        .eq("employee_id", employeeId!)
        .eq("status", "Issued")
        .order("letter_date", { ascending: false })
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as IssuedHrLetter[];
    },
  });

  const company = useQuery({
    queryKey: ["ess-letter-company", account.data?.company?.name],
    enabled: Boolean(account.data?.employee),
    staleTime: 30 * 60 * 1000,
    queryFn: () => loadSlipCompany(account.data?.company?.name),
  });

  const companyName = company.data?.name ?? account.data?.company?.name ?? "Company";
  const companyAddress = (company.data as { address?: string | null } | null)?.address ?? "";
  const empCode = account.data?.employee?.emp_code ?? "EMP";

  if (letters.isPending) return <p role="status" className="py-4 text-sm text-muted-foreground">Loading issued HR letters…</p>;
  if (letters.error) return <p role="alert" className="text-sm text-destructive">{letters.error.message}</p>;
  if (!letters.data?.length) return <Empty>No official HR letters have been issued to your profile yet.</Empty>;

  return (
    <>
      <div className="divide-y">
        {letters.data.map((ltr) => (
          <div key={ltr.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 rounded-md bg-secondary p-2.5 text-primary">
                <FileText className="size-5" />
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
                    {ltr.kind}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    Issued {formatDate(ltr.letter_date)}
                  </span>
                  {ltr.reference && (
                    <span className="text-xs text-muted-foreground">· Ref: {ltr.reference}</span>
                  )}
                </div>
                <p className="mt-1 text-sm font-semibold">{ltr.subject}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => setPreview(ltr)}>
                <Eye className="mr-1.5 size-4" />
                Preview
              </Button>
              <Button
                size="sm"
                onClick={() =>
                  void downloadIssuedLetterPdf(ltr, companyName, companyAddress, empCode).catch((err: Error) =>
                    toast.error(err.message || "Could not download PDF"),
                  )
                }
              >
                <Download className="mr-1.5 size-4" />
                Download PDF
              </Button>
            </div>
          </div>
        ))}
      </div>

      <Dialog open={Boolean(preview)} onOpenChange={(open) => { if (!open) setPreview(null); }}>
        <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] max-w-3xl overflow-y-auto">
          <DialogTitle>{preview ? `${preview.kind} · ${preview.subject}` : "Letter"}</DialogTitle>
          <DialogDescription>Official letter issued by {companyName}.</DialogDescription>
          {preview && (
            <div className="space-y-4">
              <div className="space-y-4 rounded-lg border bg-white p-6 text-slate-900">
                <div className="flex flex-wrap justify-between gap-3 border-b-2 border-slate-900 pb-3">
                  <div>
                    <div className="text-lg font-extrabold uppercase">{companyName}</div>
                    {companyAddress && (
                      <div className="whitespace-pre-wrap text-xs text-slate-600">{companyAddress}</div>
                    )}
                  </div>
                  <div className="text-right text-xs">
                    <div className="font-bold uppercase">Private &amp; Confidential</div>
                    {preview.reference && (
                      <div>
                        Ref: <b>{preview.reference}</b>
                      </div>
                    )}
                    <div>
                      Date: <b>{preview.letter_date}</b>
                    </div>
                  </div>
                </div>
                <div className="text-sm">
                  To, <b>{preview.recipient}</b> ({empCode})
                </div>
                <div className="border-y bg-slate-50 px-3 py-1.5 text-sm font-bold">
                  Subject: {preview.subject}
                </div>
                <div className="whitespace-pre-wrap text-sm leading-relaxed text-slate-800">
                  {preview.body}
                </div>
                <div className="pt-4 text-sm">
                  <div className="font-semibold">For {companyName}</div>
                  <div className="mt-6 font-bold">{preview.signatory || "Authorized Signatory"}</div>
                </div>
                {typeof (preview.details as Record<string, unknown> | null)?.["annexure"] === "string" && (preview.details as Record<string, unknown>)["annexure"] && (
                  <pre className="overflow-x-auto rounded border bg-slate-50 p-3 font-mono text-xs">
                    {String((preview.details as Record<string, unknown>)["annexure"])}
                  </pre>
                )}
              </div>
              <Button
                onClick={() =>
                  void downloadIssuedLetterPdf(preview, companyName, companyAddress, empCode).catch((err: Error) =>
                    toast.error(err.message || "Could not download PDF"),
                  )
                }
              >
                <Download className="mr-1.5 size-4" />
                Download PDF ({letterFileName(empCode, preview.kind)})
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

type PublishedHrPolicy = {
  id: string;
  client_id: string;
  policy_code: string;
  title: string;
  version_no: string;
  effective_date: string;
  rendered_html: string;
  repeat_header_every_page: boolean;
  use_letterhead: boolean;
  status: string;
  published_at: string | null;
};

type PolicyAcknowledgement = {
  id: string;
  client_id: string;
  policy_id: string;
  employee_id: string;
  acknowledged_at: string;
};

function policyHtmlToLines(html: string): string[] {
  return String(html ?? "")
    .replace(/<\/(h1|h2|h3|p|tr|li|div)>/gi, "\n")
    .replace(/<\/(th|td)>/gi, " | ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&bull;/g, "•")
    .replace(/&mdash;/g, "-")
    .replace(/₹/g, "Rs.")
    .replace(/[–—]/g, "-")
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .filter(Boolean);
}

async function downloadPublishedPolicyPdf(
  policy: PublishedHrPolicy,
  companyName: string,
  companyAddress: string,
) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const lines = policyHtmlToLines(policy.rendered_html);

  const paintPageChrome = (pageNo: number, totalPages?: number) => {
    if (policy.repeat_header_every_page || pageNo === 1) {
      if (policy.use_letterhead) {
        doc.setFillColor(241, 245, 249);
        doc.rect(12, 8, 186, 16, "F");
      }
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10.5);
      doc.setTextColor(15, 23, 42);
      doc.text(companyName, 14, 14);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(71, 85, 105);
      if (companyAddress) {
        doc.text(companyAddress.slice(0, 90), 14, 19);
      }
      doc.text(
        `${policy.policy_code} | ${policy.version_no}\nEff: ${policy.effective_date}`,
        196,
        14,
        { align: "right" },
      );
      doc.setDrawColor(203, 213, 225);
      doc.line(14, 26, 196, 26);
    }

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.line(14, 284, 196, 284);
    const leftText = policy.use_letterhead
      ? `${companyName} — Official Policy Letterhead`
      : `${companyName} — ${policy.title}`;
    doc.text(leftText.slice(0, 85), 14, 289);
    doc.text(totalPages ? `Page ${pageNo} of ${totalPages}` : `Page ${pageNo}`, 196, 289, {
      align: "right",
    });
  };

  let pageNo = 1;
  let y = 33;
  paintPageChrome(pageNo);

  for (const line of lines) {
    const isHeading = /^\d+\.\s+[A-Z]/.test(line);
    const wrapped = doc.splitTextToSize(line, 182) as string[];
    const step = isHeading ? 5.2 : 4.5;
    const needed = wrapped.length * step + (isHeading ? 3.5 : 1.5);
    if (y + needed > 278) {
      doc.addPage();
      pageNo += 1;
      y = 33;
      paintPageChrome(pageNo);
    }
    if (isHeading) {
      y += 2;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10.5);
      doc.setTextColor(15, 23, 42);
    } else {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9.5);
      doc.setTextColor(30, 41, 59);
    }
    doc.text(wrapped, 14, y);
    y += wrapped.length * step + 1.5;
  }

  const total = doc.getNumberOfPages();
  for (let p = 1; p <= total; p += 1) {
    doc.setPage(p);
    paintPageChrome(p, total);
  }

  const blob = new Blob([doc.output("arraybuffer")], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const anchor = window.document.createElement("a");
  anchor.href = url;
  anchor.download = `${cleanFilePart(policy.policy_code)}_${cleanFilePart(companyName)}.pdf`;
  window.document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function CompanyPolicies() {
  const { employeeLogin } = useEssAuth();
  const employeeId = employeeLogin?.employee_id;
  const account = useEmployee();
  const clientId = account.data?.employee?.client_id ?? employeeLogin?.client_id;
  const queryClient = useQueryClient();
  const [preview, setPreview] = useState<PublishedHrPolicy | null>(null);
  const [acknowledgingId, setAcknowledgingId] = useState<string | null>(null);

  const company = useQuery({
    queryKey: ["ess-policy-company", account.data?.company?.name],
    enabled: Boolean(account.data?.employee),
    staleTime: 30 * 60 * 1000,
    queryFn: () => loadSlipCompany(account.data?.company?.name),
  });

  const policies = useQuery({
    queryKey: ["ess-published-policies", clientId],
    enabled: Boolean(clientId),
    queryFn: async () => {
      const db = payroll as unknown as {
        from: (table: string) => {
          select: (cols: string) => {
            eq: (col: string, val: string) => {
              ilike: (col2: string, val2: string) => {
                order: (col3: string, opts: { ascending: boolean }) => Promise<{ data: unknown[] | null; error: { message: string } | null }>;
              };
            };
          };
        };
      };
      const { data, error } = await db
        .from("client_hr_policies")
        .select("*")
        .eq("client_id", clientId!)
        .ilike("status", "published")
        .order("policy_code", { ascending: true });
      if (error) throw new Error(error.message);
      return (data ?? []) as PublishedHrPolicy[];
    },
  });

  const acknowledgements = useQuery({
    queryKey: ["ess-policy-acknowledgements", clientId, employeeId],
    enabled: Boolean(clientId && employeeId),
    queryFn: async () => {
      const db = payroll as unknown as {
        from: (table: string) => {
          select: (cols: string) => {
            eq: (col: string, val: string) => {
              eq: (col2: string, val2: string) => Promise<{ data: unknown[] | null; error: { message: string } | null }>;
            };
          };
        };
      };
      const { data, error } = await db
        .from("employee_policy_acknowledgements")
        .select("*")
        .eq("client_id", clientId!)
        .eq("employee_id", employeeId!);
      if (error) throw new Error(error.message);
      return (data ?? []) as PolicyAcknowledgement[];
    },
  });

  const ackMap = useMemo(
    () => new Map((acknowledgements.data ?? []).map((item) => [item.policy_id, item] as const)),
    [acknowledgements.data],
  );

  const companyName = company.data?.name ?? account.data?.company?.name ?? "Company";
  const companyAddress = (company.data as { address?: string | null } | null)?.address ?? "";

  async function handleAcknowledge(policy: PublishedHrPolicy) {
    if (!clientId || !employeeId || ackMap.has(policy.id)) return;
    setAcknowledgingId(policy.id);
    try {
      const db = payroll as unknown as {
        from: (table: string) => {
          insert: (row: Record<string, unknown>) => Promise<{ error: { message: string } | null }>;
        };
      };
      const { error } = await db
        .from("employee_policy_acknowledgements")
        .insert({
          client_id: clientId,
          policy_id: policy.id,
          employee_id: employeeId,
        });
      if (error) throw new Error(error.message);
      toast.success(`Acknowledged ${policy.policy_code}`);
      await queryClient.invalidateQueries({
        queryKey: ["ess-policy-acknowledgements", clientId, employeeId],
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not record acknowledgement");
    } finally {
      setAcknowledgingId(null);
    }
  }

  if (policies.isPending) {
    return <p role="status" className="py-4 text-sm text-muted-foreground">Loading published company policies…</p>;
  }
  if (policies.error) {
    return <p role="alert" className="text-sm text-destructive">{policies.error.message}</p>;
  }
  if (!policies.data?.length) {
    return <Empty>No company HR policies have been published to employees yet.</Empty>;
  }

  return (
    <>
      <div className="divide-y">
        {policies.data.map((pol) => {
          const ack = ackMap.get(pol.id);
          return (
            <div key={pol.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 rounded-md bg-secondary p-2.5 text-primary">
                  <ShieldCheck className="size-5" />
                </span>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
                      {pol.policy_code} · {pol.version_no}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      Effective {formatDate(pol.effective_date)}
                    </span>
                    {ack && (
                      <span className="inline-flex items-center gap-1 rounded bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-700">
                        <CheckCircle2 className="size-3.5" />
                        Acknowledged {formatDate(ack.acknowledged_at)}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-sm font-semibold">{pol.title}</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={() => setPreview(pol)}>
                  <Eye className="mr-1.5 size-4" />
                  Preview
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    void downloadPublishedPolicyPdf(pol, companyName, companyAddress).catch((err: Error) =>
                      toast.error(err.message || "Could not download PDF"),
                    )
                  }
                >
                  <Download className="mr-1.5 size-4" />
                  Download PDF
                </Button>
                <Button
                  size="sm"
                  disabled={Boolean(ack) || acknowledgingId === pol.id}
                  onClick={() => void handleAcknowledge(pol)}
                >
                  {ack ? "Acknowledged" : acknowledgingId === pol.id ? "Saving…" : "Acknowledge"}
                </Button>
              </div>
            </div>
          );
        })}
      </div>

      <Dialog open={Boolean(preview)} onOpenChange={(open) => { if (!open) setPreview(null); }}>
        <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] max-w-4xl overflow-y-auto">
          <DialogTitle>{preview ? `${preview.policy_code} · ${preview.title}` : "HR Policy"}</DialogTitle>
          <DialogDescription>
            {preview ? `${companyName} · Version ${preview.version_no} · Effective ${preview.effective_date}` : "Official company policy"}
          </DialogDescription>
          {preview && (
            <div className="space-y-4">
              <div
                className="space-y-3 rounded-lg border bg-white p-6 text-sm leading-relaxed text-slate-900 [&_h1]:text-lg [&_h1]:font-bold [&_h3]:mt-4 [&_h3]:text-sm [&_h3]:font-bold [&_p]:my-2 [&_table]:my-3 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-slate-300 [&_td]:p-2 [&_th]:border [&_th]:border-slate-300 [&_th]:bg-slate-100 [&_th]:p-2"
                dangerouslySetInnerHTML={{ __html: preview.rendered_html }}
              />
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  onClick={() =>
                    void downloadPublishedPolicyPdf(preview, companyName, companyAddress).catch((err: Error) =>
                      toast.error(err.message || "Could not download PDF"),
                    )
                  }
                >
                  <Download className="mr-1.5 size-4" />
                  Download PDF
                </Button>
                <Button
                  disabled={Boolean(ackMap.get(preview.id)) || acknowledgingId === preview.id}
                  onClick={() => void handleAcknowledge(preview)}
                >
                  {ackMap.get(preview.id)
                    ? "Acknowledged"
                    : acknowledgingId === preview.id
                      ? "Saving…"
                      : "Acknowledge Policy"}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

function payloadText(request: EssRequest) {
  return Object.entries(request.payload)
    .map(([key, value]) => `${key.replaceAll("_", " ")}: ${typeof value === "object" ? JSON.stringify(value) : String(value)}`)
    .join(" · ");
}

export function Requests({ kind, manager = false }: { kind?: string; manager?: boolean }) {
  const staged = isStagedWorkflow();
  const workflow = useWorkflowRequests();
  const own = useOwnRequestHistory(!manager);
  const assigned = useTeamRequests(manager);
  const { employeeLogin } = useEssAuth();
  const employeeId = employeeLogin?.employee_id;
  const assignedIds = assigned.data?.team.map((member) => member.employee_id) ?? [];
  const canDecide = (request: EssRequest) => manager && canDecideAssignedRequest(request, employeeId, assignedIds);
  const canWithdraw = (request: EssRequest) => !request.workflow_version && !manager && request.employee_id === employeeId && request.status === "Pending";
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState(manager && !staged ? "Pending" : "All");
  const [type, setType] = useState("All");
  const [selected, setSelected] = useState<EssRequest | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const workflowRows = staged ? workflow.data ?? [] : [];
  const workflowById = useMemo(() => new Map(workflowRows.map((row) => [row.id, row] as const)), [workflowRows]);
  const teamById = useMemo(() => new Map((assigned.data?.team ?? []).map((member) => [member.employee_id, member] as const)), [assigned.data?.team]);
  const modern = (request: EssRequest) => {
    const row = workflowById.get(request.id);
    return row && isVersionedWorkflow(row) ? row : undefined;
  };
  const source = !manager ? own.data : staged
    ? workflowRows.filter((row) => !row.is_own && (isVersionedWorkflow(row) || canManagerReviewRequest(row.kind)))
    : assigned.data?.requests.filter((request) => canManagerReviewRequest(request.kind));
  const typeLabel = (request: EssRequest) => formatRequestType(request.kind, request.payload);
  const rows = source?.filter((request) => (kind === "Travel" ? isTravelClaim(request) : requestMatchesScreen(request.kind, kind)) && (filter === "All" || requestStatus(request) === filter) && (type === "All" || typeLabel(request) === type)) ?? [];
  const types = [...new Set(source?.map(typeLabel))];
  const showForwarded = staged || source?.some((request) => requestStatus(request) === "Forwarded");
  const current = source?.find((request) => request.id === selected?.id) ?? null;
  const workflowCurrent = current ? modern(current) : undefined;
  const pending = !manager ? own.isPending : staged ? workflow.isPending : assigned.isPending;
  const error = !manager ? own.error : staged ? workflow.error : assigned.error;

  async function refresh(approved = false) {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["payroll-requests"] }),
      queryClient.invalidateQueries({ queryKey: ["payroll-team-requests"] }),
      queryClient.invalidateQueries({ queryKey: workflowQueryKey }),
      ...(approved ? ["payroll-attendance", "payroll-leave", "payroll-employee"].map((key) => queryClient.invalidateQueries({ queryKey: [key] })) : []),
    ]);
  }
  async function withdraw(request: EssRequest) {
    if (lock.current || !employeeId || !canWithdraw(request)) return;
    lock.current = true; setBusy(true);
    try {
      const result = await payroll.from("ess_requests").delete().eq("id", request.id).eq("employee_id", employeeId).eq("status", "Pending").select("id");
      if (result.error) throw result.error;
      if (!result.data?.length) throw new Error("Payroll did not withdraw this request. Refresh and check its status.");
      toast.success("Pending request withdrawn");
      setSelected(null);
      await refresh();
    } catch (cause) { toast.error(cause instanceof Error ? cause.message : "Request could not be withdrawn"); }
    finally { lock.current = false; setBusy(false); }
  }
  async function decide(request: EssRequest, status: "Approved" | "Rejected") {
    if (lock.current || !canDecide(request)) return;
    if (status === "Rejected" && !note.trim()) { toast.error("Enter a rejection reason"); return; }
    lock.current = true; setBusy(true);
    try {
      const result = await payroll.from("ess_requests").update({ status, decision_note: note.trim() }).eq("id", request.id).eq("status", "Pending").select("id");
      if (result.error) throw result.error;
      if (!result.data?.length) throw new Error("Request already decided; refresh and try again.");
      toast.success(`Request ${status.toLowerCase()}`);
      setSelected(null);
      await refresh(status === "Approved");
    } catch (cause) { toast.error(cause instanceof Error ? cause.message : "Decision could not be saved"); await refresh(); }
    finally { lock.current = false; setBusy(false); }
  }

  return <>
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div className="flex flex-wrap gap-2">{["All", "Pending", ...(showForwarded || filter === "Forwarded" ? ["Forwarded"] : []), "Approved", "Rejected"].map((status) => <Button key={status} size="sm" aria-pressed={filter === status} variant={filter === status ? "default" : "outline"} onClick={() => setFilter(status)}>{status}</Button>)}</div>{!kind && types.length > 0 && <select aria-label="Request type" className={`${fieldClass} w-auto`} value={type} onChange={(event) => setType(event.target.value)}><option value="All">All request types</option>{types.map((item) => <option key={item} value={item}>{item}</option>)}</select>}</div>
    {pending && <p role="status" className="py-6 text-center text-sm text-muted-foreground">Loading requests…</p>}
    {error && <p role="alert" className="text-sm text-destructive">{error.message}</p>}
    {!pending && !error && !rows.length && <Empty>{filter === "All" ? "No requests yet." : `No ${filter.toLowerCase()} requests.`}</Empty>}
    <div className="divide-y">{rows.map((request) => <div key={request.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
      <div><p className="text-sm font-semibold">{manager ? workflowById.get(request.id)?.employee_name ?? teamById.get(request.employee_id)?.name ?? "Team member" : typeLabel(request)} <span className="ml-1 text-xs font-normal text-muted-foreground">{request.id.slice(0, 8)}</span></p><p className="mt-1 max-w-2xl break-words text-sm">{payloadText(request) || "No additional details"}</p><p className="mt-1 text-xs text-muted-foreground">Submitted {formatDate(request.created_at)}</p></div>
      <div className="flex items-center gap-3"><Status>{requestStatus(request)}</Status><Button variant="outline" size="sm" onClick={() => { setSelected(request); setNote(""); }}>Details</Button></div>
    </div>)}</div>
    <Dialog open={!!selected} onOpenChange={(value) => { if (!value) setSelected(null); }}><DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto"><DialogTitle>{current ? typeLabel(current) : "Request"}</DialogTitle><DialogDescription>Live Payroll request and approval details.</DialogDescription>{current && <>
      <Status>{requestStatus(current)}</Status>{workflowCurrent && requestStatus(workflowCurrent) !== "Status unconfirmed" && <p className="text-sm">{workflowStage(workflowCurrent.stage)}</p>}<p className="break-words text-sm">{payloadText(current)}</p>
      <dl className="space-y-2 text-xs text-muted-foreground"><div>Submitted: {formatDate(current.created_at)}</div><div>Reviewer note: {current.decision_note || "—"}</div>{requestActivity(current).event !== "Submitted" && current.decided_at && <div>{requestActivity(current).event}: {formatDate(current.decided_at)}</div>}</dl>
      {workflowCurrent && <WorkflowDocuments key={workflowCurrent.id} request={workflowCurrent} />}
      {manager && workflowCurrent && workflowDecisionFor(workflowCurrent) && <WorkflowDecision key={`${workflowCurrent.id}-${workflowCurrent.revision}`} request={workflowCurrent} onDone={refresh} />}
      {canWithdraw(current) && <Button variant="outline" disabled={busy} onClick={() => void withdraw(current)}>Withdraw request</Button>}
      {canDecide(current) && <><label className="text-sm">Decision note<textarea aria-label="Decision note" className={fieldClass} value={note} onChange={(event) => setNote(event.target.value)} /></label><div className="flex gap-3"><Button disabled={busy} onClick={() => void decide(current, "Approved")}>Approve</Button><Button disabled={busy} variant="destructive" onClick={() => void decide(current, "Rejected")}>Reject</Button></div></>}
    </>}</DialogContent></Dialog>
  </>;
}

export function LeaveModule() {
  const leave = useLeave();
  const opening = leave.data?.opening;
  return <Shell title="Leave">
    <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-muted-foreground">Your live opening balances and leave approvals.</p><Button asChild><Link to="/leave/apply"><Plus />Apply leave</Link></Button></div>
    {leave.isPending && <LoadingState label="Loading leave balances…" />}{leave.error && <ErrorState error={leave.error} />}
    {leave.data && <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[["CL", "Casual leave", opening?.cl], ["SL", "Sick leave", opening?.sl], ["EL", "Earned leave", opening?.el], ["CO", "Compensatory off", opening?.comp_off]].map(([code, label, balance]) => <Card key={String(code)}><div className="flex justify-between"><p className="text-sm font-medium">{label}</p><CalendarDays className="size-5 text-primary" /></div><p className="mt-4 text-3xl font-semibold">{balance ?? "—"}<span className="ml-2 text-xs font-normal text-muted-foreground">days</span></p><p className="mt-3 text-xs text-muted-foreground">{opening ? `Opening balance · As of ${formatDate(opening.as_of)}` : "No opening balance assigned"}</p></Card>)}</div>}
    {leave.data?.context && <p className="text-xs text-muted-foreground">Your current Payroll leave policy is connected. Final balances are determined during Payroll processing and approval.</p>}
    <Card title="Leave applications"><Requests kind="Leave" /></Card>
  </Shell>;
}

function attendanceStatus(value: string | null | undefined) {
  return ({ P: "Present", A: "Absent", HD: "Half day", WO: "Weekly off", H: "Holiday", CO: "Compensatory off" } as Record<string, string>)[value ?? ""] ?? value ?? "—";
}
export function AttendanceModule() {
  const attendance = useAttendance();
  const now = new Date();
  const [month, setMonth] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [day, setDay] = useState(now.getDate());
  const [mode, setMode] = useState("Calendar");
  const [dialog, setDialog] = useState<"Attendance" | "Overtime" | "">("");
  const [week, setWeek] = useState(0);
  const monthKey = `${month.y}-${String(month.m + 1).padStart(2, "0")}`;
  const daily = attendance.data?.daily.filter((record) => record.day.startsWith(monthKey)) ?? [];
  const monthly = attendance.data?.monthly.find((record) => record.pay_month.startsWith(monthKey));
  const selectedWeekStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (now.getDay() + 6) % 7 + week * 7);
  const weekDays = Array.from({ length: 7 }, (_, index) => new Date(selectedWeekStart.getFullYear(), selectedWeekStart.getMonth(), selectedWeekStart.getDate() + index));
  const selected = daily.find((record) => Number(record.day.slice(8, 10)) === day);
  const start = new Date(month.y, month.m, 1).getDay();
  const days = new Date(month.y, month.m + 1, 0).getDate();
  function shift(amount: number) { const date = new Date(month.y, month.m + amount, 1); setMonth({ y: date.getFullYear(), m: date.getMonth() }); setDay(1); }
  return <Shell title="Attendance">
    <div className="grid gap-4 sm:grid-cols-4">{[["Present", monthly?.present], ["Paid days", monthly?.paid_days], ["Weekly offs", monthly?.weekly_off], ["Leave without pay", monthly?.lop]].map(([label, value]) => <Card key={String(label)}><p className="text-xs text-muted-foreground">{label}</p><p className="mt-2 text-3xl font-semibold">{value ?? "—"}</p><p className="mt-2 text-xs text-muted-foreground">Live month summary</p></Card>)}</div>
    <div id="punch"><Card title="Mobile GPS / selfie attendance"><MobileAttendance /></Card></div>
    <Card>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-2"><Button variant="ghost" size="icon" aria-label="Previous month" onClick={() => shift(-1)}><ChevronLeft /></Button><h2 className="w-36 text-center font-semibold">{new Date(month.y, month.m, 1).toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</h2><Button variant="ghost" size="icon" aria-label="Next month" onClick={() => shift(1)}><ChevronRight /></Button></div><div className="flex flex-wrap gap-2">{["Calendar", "Daily logs", "Weekly timesheet"].map((item) => <Button key={item} size="sm" variant={mode === item ? "default" : "outline"} onClick={() => setMode(item)}>{item}</Button>)}</div></div>
      {attendance.isPending && <p role="status" className="py-8 text-center text-sm text-muted-foreground">Loading attendance…</p>}{attendance.error && <p role="alert" className="text-sm text-destructive">{attendance.error.message}</p>}
      {!attendance.isPending && mode === "Calendar" && <div className="grid grid-cols-7 gap-1 sm:gap-2">{["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((value) => <div className="py-2 text-center text-xs text-muted-foreground" key={value}>{value}</div>)}{Array.from({ length: start }, (_, index) => <div key={`blank${index}`} />)}{Array.from({ length: days }, (_, index) => index + 1).map((value) => { const record = daily.find((item) => Number(item.day.slice(8, 10)) === value); const status = attendanceStatus(record?.workbook_status ?? record?.status); return <Button key={value} variant="ghost" aria-label={`Day ${value}`} onClick={() => setDay(value)} className={`flex h-16 flex-col gap-1 rounded-md border p-1 sm:h-20 ${day === value ? "border-primary bg-secondary" : "border-border"}`}><span>{value}</span><span className={`size-1.5 rounded-full ${record ? "bg-primary" : "bg-muted"}`} /><span className="hidden text-[9px] font-normal text-muted-foreground sm:block">{status}</span></Button>; })}</div>}
      {!attendance.isPending && mode === "Daily logs" && (daily.length ? <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr>{["Date", "Status", "In", "Out", "Hours"].map((heading) => <th className="border-b px-2 py-3 text-xs" key={heading}>{heading}</th>)}</tr></thead><tbody>{daily.map((record) => <tr key={record.id} className="border-b"><td className="p-3">{formatDate(record.day)}</td><td><Status>{attendanceStatus(record.workbook_status ?? record.status)}</Status></td><td>{formatAttendanceTime(record.in_time)}</td><td>{formatAttendanceTime(record.out_time)}</td><td>{attendanceHours(record.in_time, record.out_time)}</td></tr>)}</tbody></table></div> : <Empty>No daily attendance records for this month.</Empty>)}
      {!attendance.isPending && !attendance.error && mode === "Weekly timesheet" && <div>
        <div className="mb-3 flex items-center justify-between gap-2"><Button variant="outline" size="icon" aria-label="Previous week" onClick={() => setWeek(week - 1)}><ChevronLeft /></Button><p className="text-center text-sm font-medium">{selectedWeekStart.toLocaleDateString("en-IN", { day: "numeric", month: "short" })} – {weekDays[6]?.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</p><Button variant="outline" size="icon" aria-label="Next week" onClick={() => setWeek(week + 1)}><ChevronRight /></Button></div>
        <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr>{["Day", "Status", "In", "Out", "Hours"].map((value) => <th className="border-b p-2 text-xs" key={value}>{value}</th>)}</tr></thead><tbody>{weekDays.map((date) => {
          const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
          const record = attendance.data?.daily.find((entry) => entry.day === key);
          const status = record?.workbook_status ?? record?.status;
          return <tr className="border-b last:border-0" key={key}><th scope="row" className="whitespace-nowrap p-2 text-xs font-medium">{date.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })}</th><td className="p-2">{status ? <Status>{attendanceStatus(status)}</Status> : <span className="text-muted-foreground">—</span>}</td><td className="p-2">{formatAttendanceTime(record?.in_time)}</td><td className="p-2">{formatAttendanceTime(record?.out_time)}</td><td className="whitespace-nowrap p-2">{attendanceHours(record?.in_time ?? null, record?.out_time ?? null)}</td></tr>;
        })}</tbody></table></div>
      </div>}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t pt-5"><div><p className="text-sm font-semibold">{day} {new Date(month.y, month.m).toLocaleDateString("en-IN", { month: "long", year: "numeric" })} · {attendanceStatus(selected?.workbook_status ?? selected?.status)}</p><p className="mt-1 text-xs text-muted-foreground">Corrections are submitted for approval; attendance tables are never edited directly.</p></div><Button variant="outline" onClick={() => setDialog("Attendance")}>Regularize attendance</Button></div>
    </Card>
    <Tabs defaultValue="corrections"><TabsList><TabsTrigger value="corrections">Corrections</TabsTrigger><TabsTrigger value="overtime">Overtime</TabsTrigger></TabsList>
      <TabsContent value="corrections"><Card title="Correction history"><Requests kind="Attendance" /></Card></TabsContent>
      <TabsContent value="overtime"><Card title="Overtime requests"><Button className="mb-4" onClick={() => setDialog("Overtime")}><Clock3 />Request overtime</Button><Requests kind="Overtime" /></Card></TabsContent>
    </Tabs><RequestDialog kind={dialog} open={Boolean(dialog)} onClose={() => setDialog("")} />
  </Shell>;
}

function payMonth(value: string) {
  return new Date(`${value.slice(0, 7)}-01T00:00:00`).toLocaleDateString("en-IN", { month: "short", year: "numeric" });
}

export function PayrollModule() {
  const [tab, setTab] = useState("payslips");
  const payslips = usePayslips(tab === "payslips");
  const [preview, setPreview] = useState<Payslip | null>(null);
  const account = useEmployee();
  const employee = account.data?.employee;
  const fallbackName = account.data?.company?.name;
  const company = useQuery({ queryKey: ["payroll-slip-company", employee?.id, employee?.client_id, fallbackName], enabled: Boolean(preview && employee), staleTime: 30 * 60 * 1000, queryFn: () => loadSlipCompany(fallbackName) });
  const download = (line: Payslip) => { void printPayslip(line as unknown as Payslip & Record<string, unknown>, employee, fallbackName).catch((error: Error) => toast.error(error.message)); };
  const rows = payslips.data ?? [];
  const latest = rows[0];
  return <Shell title="Payroll & salary">
    <Tabs value={tab} onValueChange={setTab}>
    <TabsList className="h-auto flex-wrap justify-start">{([["payslips", "Payslips"], ["tax", "Tax & declarations"], ["advances", "Loans & advances"]] as const).map(([value, label]) => <TabsTrigger key={value} value={value}>{label}</TabsTrigger>)}</TabsList>
    <TabsContent value="payslips" className="space-y-4">
    <div className="grid gap-4 sm:grid-cols-3">{[["Latest net pay", latest ? inr(latest.net_pay) : "—"], ["Latest gross pay", latest ? inr(latest.gross) : "—"], ["Paid days", latest ? String(latest.paid_days) : "—"]].map(([label, value]) => <Card key={label}><p className="text-xs text-muted-foreground">{label}</p><p className="mt-3 text-2xl font-semibold">{value}</p><p className="mt-2 text-xs text-muted-foreground">Locked or approved Payroll months only</p></Card>)}</div>
    <Card title="My payslips">{payslips.isPending && <p role="status" className="py-6 text-center text-sm text-muted-foreground">Loading final payslips…</p>}{payslips.error && <p role="alert" className="text-sm text-destructive">{payslips.error.message}</p>}{!payslips.isPending && !payslips.error && !rows.length && <Empty>No locked or approved payslips yet.</Empty>}<div className="divide-y">{rows.map((line) => <div key={line.id} className="flex flex-wrap items-center justify-between gap-4 py-4"><div className="flex items-center gap-3"><span className="rounded-md bg-secondary p-3 text-primary"><FileText className="size-5" /></span><div><h3 className="text-sm font-semibold">{payMonth(line.pay_month)}</h3><p className="mt-1 text-xs text-muted-foreground">Net pay {inr(line.net_pay)} · {line.run_status}</p></div></div><div className="flex gap-2"><Button variant="outline" onClick={() => setPreview(line)}>Preview</Button><Button variant="ghost" size="icon" aria-label={`Download ${line.pay_month} payslip`} onClick={() => download(line)}><Download /></Button></div></div>)}</div></Card>
    {latest && <Card title={`Final payslip breakdown · ${payMonth(latest.pay_month)}`}><div className="grid gap-6 sm:grid-cols-2"><div><h3 className="mb-3 text-sm font-semibold text-success">Earnings</h3>{[["Basic", latest.basic], ["DA", latest.da], ["HRA", latest.hra], ["Conveyance", latest.conveyance], ["Other", latest.other], ["Gross earnings", latest.gross]].map(([label, value]) => <p key={String(label)} className="flex justify-between border-b py-3 text-sm"><span>{label}</span><span>{inr(value as number | null)}</span></p>)}</div><div><h3 className="mb-3 text-sm font-semibold text-destructive">Deductions</h3>{[["Employee PF", latest.pf_ee], ["ESI", latest.esi_ee], ["Professional tax", latest.pt], ["TDS", latest.tds], ["Other", latest.other_deduction], ["Total deductions", latest.total_deduction]].map(([label, value]) => <p key={String(label)} className="flex justify-between border-b py-3 text-sm"><span>{label}</span><span>{inr(value as number | null)}</span></p>)}</div></div></Card>}
    </TabsContent>
    <TabsContent value="tax"><TaxContent /></TabsContent>
    <TabsContent value="advances"><PayrollLoans /></TabsContent>
    </Tabs>
    <Dialog open={!!preview} onOpenChange={(value) => { if (!value) setPreview(null); }}><DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] max-w-4xl overflow-y-auto"><DialogTitle>{preview ? payMonth(preview.pay_month) : ""} payslip</DialogTitle><DialogDescription>Live final Payroll record.</DialogDescription>{preview && <><style>{SLIP_CSS}</style><div className="overflow-x-auto"><div className="min-w-[680px]"><StandardPayslip line={preview} emp={employee} client={company.data ?? (account.data?.company ? { name: account.data.company.name } : null)} month={preview.pay_month} revealBank={false} /></div></div><Button onClick={() => download(preview)}><Download />Print / Save as PDF</Button></>}</DialogContent></Dialog>
  </Shell>;
}

function mask(value: string | null) { return value ? `•••• ${value.slice(-4)}` : "—"; }
export function ProfileModule() {
  const account = useEmployee();
  const employee = account.data?.employee;
  if (account.isLoading) return <Shell title="My profile"><LoadingState label="Loading employee profile…" /></Shell>;
  if (account.error || !employee) return <Shell title="My profile"><ErrorState error={account.error} /></Shell>;
  const sections = [
    { title: "Personal details", rows: [["Name", employee.name], ["Date of birth", formatDate(employee.dob)], ["Gender", employee.gender], ["Father's name", employee.father_name]] },
    { title: "Contact & address", rows: [["Email", employee.email], ["Phone", employee.mobile], ["Address", employee.address]] },
    { title: "Employment information", rows: [["Employee code", employee.emp_code], ["Department", employee.department], ["Designation", employee.designation], ["Reporting manager", employee.reporting_manager], ["Joining date", formatDate(employee.doj)], ["Status", employee.status]] },
    { title: "Bank & statutory details", rows: [["Bank", employee.bank_name], ["Account", mask(employee.bank_account)], ["IFSC", employee.ifsc], ["PAN", mask(employee.pan)], ["Aadhaar", mask(employee.aadhaar)], ["UAN", mask(employee.uan)]] },
  ];
  const links = [["/id-card", "Employee ID card"], ["/documents", "My documents"], ["/requests", "My requests"], ["/onboarding", "Onboarding"], ["/exit", "Resignation and exit"], ["/helpdesk", "HR helpdesk"], ["/settings", "Settings"]] as const;
  return <Shell title="My profile">
    <section className="flex flex-wrap items-center gap-4 rounded-lg border bg-card p-5"><span className="grid size-14 shrink-0 place-items-center rounded-lg bg-secondary text-lg font-semibold text-primary">{employee.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("")}</span><div className="min-w-0 flex-1"><h2 className="break-words text-xl font-semibold">{employee.name}</h2><p className="mt-1 text-sm text-muted-foreground">{employee.designation ?? "Employee"} · {employee.emp_code}</p>{account.data?.company?.name && <p className="mt-1 text-xs text-muted-foreground">{account.data.company.name}</p>}</div></section>
    <section className="rounded-lg border bg-secondary p-5"><p className="text-xs text-muted-foreground">Reporting manager</p><p className="mt-1 text-sm font-semibold">{employee.reporting_manager || "Not assigned"}</p></section>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{links.map(([to, label]) => <Button key={to} asChild variant="outline" className="h-12 justify-between bg-card"><Link to={to}><span>{label}{workspaceGroups.some((group) => group.items.some((item) => item.to === to && "upcoming" in item)) && <span className="block text-xs font-normal text-muted-foreground">Coming soon</span>}</span><ArrowRight /></Link></Button>)}</div>
    <div className="grid gap-4 md:grid-cols-2">{sections.map((section) => <Card key={section.title} title={section.title}><dl className="space-y-4">{section.rows.map(([label, value]) => <div key={label} className="grid grid-cols-2 gap-3 text-sm"><dt className="text-muted-foreground">{label}</dt><dd className="break-words text-right">{value || "—"}</dd></div>)}</dl></Card>)}</div>
    <Card title="Profile update requests"><Availability title="Profile changes" detail="Contact HR to update your profile. Payroll does not accept employee profile change requests through ESS yet." /></Card>
  </Shell>;
}

function TaxDocuments() {
  const documents = useTaxDocuments();
  if (documents.isPending) return <p role="status" className="py-4 text-sm text-muted-foreground">Loading tax documents…</p>;
  if (documents.error) return <p role="alert" className="text-sm text-destructive">{documents.error.message}</p>;
  if (!documents.data?.length) return <Empty>No issued Form 16 documents uploaded by your employer yet.</Empty>;
  return <div className="divide-y">{documents.data.map((document) => <div key={document.id} className="flex flex-wrap items-center justify-between gap-3 py-4"><div><p className="text-sm font-medium">{document.label} · FY {document.fy_start}–{document.fy_start + 1}</p><p className="mt-1 text-xs text-muted-foreground">Issued {formatDate(document.created_at)}</p></div><Button variant="outline" onClick={async () => { const result = await payroll.storage.from("employee-tax-documents").download(document.storage_path); if (result.error) { toast.error("Document could not be downloaded"); return; } const url = URL.createObjectURL(result.data); const anchor = window.document.createElement("a"); anchor.href = url; anchor.download = `Form16-FY${document.fy_start}.pdf`; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }}><Download />Download PDF</Button></div>)}</div>;
}

function Availability({ title, detail }: { title: string; detail: string }) {
  return <div className="py-7 text-center"><Status>Coming soon</Status><h2 className="mt-3 text-base font-semibold">{title}</h2><p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">{detail}</p></div>;
}

function ModuleSections({ title, sections }: { title: string; sections: readonly (readonly [string, string])[] }) {
  return <Shell title={title}><Tabs defaultValue={sections[0]?.[0] ?? ""}><TabsList className="h-auto flex-wrap justify-start">{sections.map(([label]) => <TabsTrigger key={label} value={label}>{label}</TabsTrigger>)}</TabsList>{sections.map(([label, detail]) => <TabsContent key={label} value={label}><Card><Availability title={label} detail={detail} /></Card></TabsContent>)}</Tabs></Shell>;
}

export function DocumentsModule() {
  return <Shell title="My documents"><Tabs defaultValue="uploads"><TabsList className="h-auto flex-wrap justify-start"><TabsTrigger value="uploads">My uploads</TabsTrigger><TabsTrigger value="tax">Form 16</TabsTrigger><TabsTrigger value="payslips">Payslips</TabsTrigger><TabsTrigger value="employment">Employment documents</TabsTrigger><TabsTrigger value="policies">Company policies</TabsTrigger></TabsList><TabsContent value="uploads"><div className="space-y-6"><Card title="Upload pending documents">{isStagedWorkflow() ? <PendingDocumentUpload documentTypes={hrDocumentTypes} /> : <Availability title="Document uploads" detail="Employee document uploads will be enabled after Payroll's private document workflow passes staging verification." />}</Card>{isStagedWorkflow() && <Card title="Document request history"><Requests kind="hr_document" /></Card>}</div></TabsContent><TabsContent value="tax"><Card title="Issued Form 16 documents"><TaxDocuments /></Card></TabsContent><TabsContent value="payslips"><Card title="My payslips"><Button asChild><Link to="/payroll">Open payslips<ArrowRight /></Link></Button></Card></TabsContent><TabsContent value="employment"><Card title="Issued HR letters & certificates"><EmploymentLetters /></Card></TabsContent><TabsContent value="policies"><Card title="Published company HR policies"><CompanyPolicies /></Card></TabsContent></Tabs></Shell>;
}

export function ExpensesModule({ travel = false }: { travel?: boolean }) {
  const [open, setOpen] = useState(false);
  if (travel) return <Shell title="Travel"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-sm font-semibold">Travel expense claims</p><p className="mt-1 text-sm text-muted-foreground">{isStagedWorkflow() ? "Your manager can forward claims to an authorised Accounts or HR approver for a final decision." : "Track your manager’s decision here. Contact HR or Accounts for payment status."}</p></div><Button onClick={() => setOpen(true)}><Plus />New travel claim</Button></div><Card title="Travel claim history"><Requests kind="Travel" /></Card><RequestDialog kind="Travel" open={open} onClose={() => setOpen(false)} /></Shell>;
  return <Shell title="Expenses"><div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-muted-foreground">Reimbursement claims</p><Button onClick={() => setOpen(true)}><Plus />New claim</Button></div><Tabs defaultValue="claims"><TabsList><TabsTrigger value="claims">My claims</TabsTrigger><TabsTrigger value="receipts">Receipts</TabsTrigger></TabsList><TabsContent value="claims"><Card title="Claim history"><Requests kind="Expense claim" /></Card></TabsContent><TabsContent value="receipts"><Card>{isStagedWorkflow() ? <Requests kind="Expense claim" /> : <Availability title="Receipt attachments" detail="Payroll accepts claim details and amounts; receipt uploads are not available in ESS yet." />}</Card></TabsContent></Tabs><RequestDialog kind="Expense claim" open={open} onClose={() => setOpen(false)} /></Shell>;
}

function PayrollLoans() {
  const loans = usePayrollLoans();
  if (loans.isPending) return <LoadingState label="Loading loans and advances…" />;
  if (loans.error) return <ErrorState error={loans.error} />;
  return <Card title="Recorded loans and advances">{!loans.data?.length ? <Empty>No loans or advances recorded in Payroll.</Empty> : <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr>{["Type", "Amount", "Instalment", "Recovered", "Status"].map((label) => <th className="border-b p-3 text-xs" key={label}>{label}</th>)}</tr></thead><tbody>{loans.data.map((loan) => <tr key={loan.id} className="border-b last:border-0">{[loan.kind, inr(loan.amount), inr(loan.emi), inr(loan.recovered)].map((value, index) => <td key={index} className="whitespace-nowrap p-3">{value}</td>)}<td className="p-3"><Status>{loan.status}</Status></td></tr>)}</tbody></table></div>}<p className="mt-3 text-xs text-muted-foreground">New advance requests are not available in ESS yet.</p></Card>;
}

export function TeamModule({ approval = false }: { approval?: boolean }) {
  const { employeeLogin } = useEssAuth();
  const team = usePayrollTeam();
  const requests = useTeamRequests(!approval);
  const [day, setDay] = useState(() => new Date().toLocaleDateString("sv-SE"));
  const members = team.data ?? [];
  const leave = requests.data ? approvedTeamLeave(requests.data.requests, day) : null;
  const staged = isStagedWorkflow();
  const workflow = useWorkflowRequests(!approval);
  const assignedIds = members.map((member) => member.employee_id);
  const canDecideLegacy = (row: EssRequest) => canDecideAssignedRequest(row, employeeLogin?.employee_id, assignedIds);
  const legacyPending = requests.data?.requests.filter(canDecideLegacy).length;
  const pending = staged ? workflow.data?.filter((row) => !row.is_own && (Boolean(workflowDecisionFor(row)) || canDecideLegacy(row))).length : legacyPending;
  const ready = team.data && !team.error;
  const workflowApprovals = approval && staged;
  return <Shell title={approval ? "Approval centre" : "My team"}>
    <div className="flex flex-wrap items-end justify-between gap-3">
      {approval ? <p className="text-sm text-muted-foreground">{workflowApprovals ? "Payroll shows only the requests you are authorised to review." : "Attendance, leave, overtime and expense requests from your assigned team. Tax and HR-only requests stay with authorised HR/admin."}</p> : <label className="space-y-1 text-sm">Leave overview date<input type="date" required className={fieldClass} value={day} onChange={(event) => { if (event.target.value) setDay(event.target.value); }} /></label>}
      <Button asChild variant="outline"><Link to={approval ? "/my-team" : "/approvals"}><ClipboardCheck />{approval ? "My team" : "Open approvals"}</Link></Button>
    </div>
    {!workflowApprovals && team.isPending && <LoadingState label="Loading assigned team…" />}{!workflowApprovals && team.error && <ErrorState error={team.error} />}
    {(ready || workflowApprovals) && (approval ? <Card title="Assigned approvals"><Requests manager /></Card> : <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">{[["Team members", members.length], ["Approved leave on selected date", leave?.today ?? "—"], ["Pending approvals", pending ?? "—"]].map(([label, value]) => <Card key={label}><p className="text-xs text-muted-foreground">{label}</p><p className="mt-2 text-2xl font-semibold">{value}</p></Card>)}</div>
      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Assigned reporting team">{members.length ? <div className="divide-y">{members.map((member) => <div key={member.employee_id} className="flex items-center gap-3 py-3"><Users className="size-5 shrink-0 text-primary" /><div className="min-w-0"><p className="break-words text-sm font-semibold">{member.name}</p><p className="text-xs text-muted-foreground">{member.emp_code}</p></div></div>)}</div> : <Empty>No reporting team members are assigned in Payroll.</Empty>}</Card>
        <Card title="Upcoming team leave">{requests.error ? <p role="alert" className="text-sm text-destructive">Team leave could not load.</p> : requests.isPending ? <p role="status" className="text-sm text-muted-foreground">Loading team leave…</p> : leave?.upcoming.length ? <ul className="divide-y">{leave.upcoming.map((entry) => <li key={entry.id} className="flex flex-wrap justify-between gap-2 py-3 text-sm"><span className="font-medium">{members.find((member) => member.employee_id === entry.employeeId)?.name ?? "Team member"}</span><span className="text-muted-foreground">{formatDate(entry.from)}{entry.from !== entry.to && ` – ${formatDate(entry.to)}`}</span></li>)}</ul> : <Empty>No approved leave starts after the selected date.</Empty>}</Card>
      </div>
      <Card><Availability title="Team attendance" detail="Payroll does not currently share team-wide present, absent or late totals with ESS managers." /></Card>
    </>)}
  </Shell>;
}

export function DirectoryModule() {
  const team = usePayrollTeam();
  const [query, setQuery] = useState("");
  const people = (team.data ?? []).filter((member) => `${member.name} ${member.emp_code}`.toLowerCase().includes(query.trim().toLowerCase())).sort((a, b) => a.name.localeCompare(b.name));
  return <Shell title="Employee directory"><div className="max-w-lg"><input type="search" aria-label="Search employees" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by name or employee code" className={fieldClass} /></div>{team.isPending && <LoadingState />}{team.error && <ErrorState error={team.error} />}
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{people.map((member) => <Card key={member.employee_id}><div className="flex items-center gap-3"><span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-md bg-secondary text-xs font-semibold text-primary">{member.name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join("").toUpperCase()}</span><div className="min-w-0"><h2 className="break-words text-sm font-semibold">{member.name}</h2><p className="text-xs text-muted-foreground">{member.emp_code}</p></div></div></Card>)}</div>
    {team.data && !team.error && !people.length && <Empty>{query.trim() ? "No reporting team members match your search." : "No reporting team members are assigned in Payroll."}</Empty>}<p className="text-xs text-muted-foreground">Only your Payroll-assigned reporting team is visible.</p>
  </Shell>;
}

const notificationCategories = [
  { label: "All", kinds: [] }, { label: "Attendance", kinds: ["regularise", "overtime"] }, { label: "Leave", kinds: ["leave"] }, { label: "Payroll", kinds: ["it_declaration"] }, { label: "Expenses", kinds: ["reimbursement", "travel"] }, { label: "Decisions", kinds: [] }, { label: "HR helpdesk", kinds: [] },
];

export function NotificationsModule() {
  const requests = useOwnRequestHistory();
  const [category, setCategory] = useState("All");
  const kinds = notificationCategories.find((item) => item.label === category)?.kinds ?? [];
  const activity = (requests.data ?? []).map((request) => ({ request, ...requestActivity(request) }))
    .filter(({ request, event }) => category === "All" || (category === "Decisions" ? event === "Decided" : kinds.includes(request.kind)))
    .sort((a, b) => Date.parse(b.sortDate) - Date.parse(a.sortDate)).slice(0, 20);
  return <Shell title="Notifications"><div className="flex flex-wrap gap-2" aria-label="Notification categories">{notificationCategories.map(({ label }) => <Button key={label} size="sm" variant={label === category ? "default" : "outline"} aria-pressed={label === category} onClick={() => setCategory(label)}>{label}</Button>)}</div>
    <Card title="Request activity">{category === "HR helpdesk" ? <Availability title="HR helpdesk activity" detail="HR ticket notifications are not connected to Payroll ESS." /> : <>
      {requests.isPending && <p role="status" className="py-5 text-sm text-muted-foreground">Loading request activity…</p>}
      {requests.error && <p role="alert" className="text-sm text-destructive">{requests.error.message}</p>}
      {!requests.isPending && !requests.error && !activity.length && <Empty>No request activity in this category.</Empty>}
      <div className="divide-y">{activity.map(({ request, event, date }) => <Link to="/requests" key={request.id} className="flex items-center gap-4 py-4"><FileText className="size-4 shrink-0 text-primary" /><div className="min-w-0 flex-1"><p className="text-sm">{formatRequestType(request.kind, request.payload)} · {requestStatus(request)}</p>{date && <p className="mt-1 text-xs text-muted-foreground">{event} {formatDate(date)}</p>}</div><ArrowRight className="size-4 shrink-0" /></Link>)}</div>
    </>}</Card><p className="text-xs text-muted-foreground">Push, SMS and email delivery are not connected.</p>
  </Shell>;
}

export function UpdatesModule() {
  return <ModuleSections title="Company updates" sections={[["Announcements", "Company announcements are not available in Payroll ESS yet."], ["Events", "Company events are not available in Payroll ESS yet."], ["Celebrations", "Birthdays and anniversaries are not shared through Payroll ESS yet."], ["Recognition", "Employee recognition is not available in Payroll ESS yet."], ["Feedback", "Company feedback is not available in Payroll ESS yet."]]} />;
}

export function LifecycleModule() {
  return <Shell title="Onboarding & exit"><p className="text-sm text-muted-foreground">Live HR-managed joining, document verification and exit-clearance records from Payroll.</p><div className="grid gap-3 sm:grid-cols-2"><Button asChild variant="outline" className="h-auto justify-between py-3"><Link to="/onboarding"><span>Onboarding<span className="block text-xs font-normal text-muted-foreground">Live HR checklist</span></span><ArrowRight /></Link></Button><Button asChild variant="outline" className="h-auto justify-between py-3"><Link to="/exit"><span>Resignation and exit<span className="block text-xs font-normal text-muted-foreground">Live HR clearance</span></span><ArrowRight /></Link></Button></div></Shell>;
}

function TaxContent() {
  const [open, setOpen] = useState(false);
  return <div className="space-y-4"><Card title="Issued Form 16 documents"><TaxDocuments /></Card><Card title="Investment declarations"><Button onClick={() => setOpen(true)}>Submit declaration</Button><p className="mt-3 text-xs text-muted-foreground">Proof uploads are not available in ESS yet.</p></Card><Card title="Declaration history"><Requests kind="Tax declaration" /></Card><RequestDialog kind="Tax declaration" open={open} onClose={() => setOpen(false)} /></div>;
}

export function TaxModule() { return <Shell title="Tax & investments"><TaxContent /></Shell>; }

export function MoreModule() {
  const team = usePayrollTeam();
  const account = useEmployee();
  const workflow = useWorkflowRequests();
  return <Shell title="More">{visibleGroups(Boolean(account.data?.employee.is_approver || team.data?.length || workflow.data?.some(workflowDecisionFor))).slice(1).map((group) => <section key={group.label}><h2 className="mb-3 text-sm font-semibold">{group.label}</h2><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{group.items.map((item) => <Link key={item.to} to={item.to} className="flex min-h-18 items-center gap-3 rounded-lg border bg-card p-4 hover:border-primary/40"><span className="grid size-9 shrink-0 place-items-center rounded-md bg-secondary text-primary"><item.icon className="size-4" /></span><span className="min-w-0 flex-1 text-sm font-medium">{item.label}{"upcoming" in item && <span className="mt-0.5 block text-xs font-normal text-muted-foreground">Coming soon</span>}</span><ArrowRight className="size-4 shrink-0 text-muted-foreground" /></Link>)}</div></section>)}</Shell>;
}

export function SettingsModule() {
  const account = useEmployee();
  return <Shell title="Settings"><Card title="Live account"><dl className="space-y-4 text-sm">{[["Employee", account.data?.employee.name], ["Employee code", account.data?.employee.emp_code], ["Company", account.data?.company?.name]].map(([label, value]) => <div key={label} className="flex justify-between gap-4"><dt className="text-muted-foreground">{label}</dt><dd className="break-all text-right">{account.isLoading ? "Loading…" : value ?? "—"}</dd></div>)}</dl>{account.error && <div className="mt-4 space-y-3"><p role="alert" className="text-sm text-destructive">{account.error.message}</p><Button variant="outline" onClick={() => void account.refetch()} disabled={account.isFetching}>{account.isFetching ? "Trying again…" : "Try again"}</Button></div>}</Card><Card title="Account & security"><p className="text-sm text-muted-foreground">Employee credentials and access permissions are managed in Pinyx Payroll. Contact your employer for password or permission changes.</p></Card><div className="max-w-xs"><InstallControl /></div></Shell>;
}
