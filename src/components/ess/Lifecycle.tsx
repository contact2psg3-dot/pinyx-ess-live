import type { ReactNode } from "react";
import { CalendarDays, CheckCircle2, FileCheck2, UserRoundCheck } from "lucide-react";
import { Card, Empty, ErrorState, LoadingState, Shell, Status } from "./Shell";
import { formatDate, useEmployee } from "@/lib/ess/payroll-data";
import { LifecycleRequestForm } from "./WorkflowControls";
import { PendingDocumentUpload } from "./PendingDocumentUpload";
import { isStagedWorkflow } from "@/lib/ess/workflow";
import type { Employee } from "@/lib/payroll-types";
import {
  checklistSummary,
  hasExitRecord,
  joiningDocuments,
  offboardingItems,
  onboardingItems,
  pendingHrDocuments,
} from "@/lib/ess/lifecycle";

function ChecklistCard({ title, items, values }: { title: string; items: readonly string[]; values: Record<string, unknown> }) {
  const summary = checklistSummary(items, values);
  return <Card title={title}>
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-muted-foreground">{summary.pending.length} pending · {items.length - summary.pending.length} verified or not applicable</p>
      <Status>{summary.percent}% verified</Status>
    </div>
    <progress aria-label={`${title} progress`} className="h-2 w-full accent-primary" max={100} value={summary.percent} />
    <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{items.map((item) => {
      const state = values[item] === "Y" ? "Verified" : values[item] === "NA" ? "Not applicable" : "Pending";
      return <div key={item} className="flex items-center justify-between gap-3 rounded-md border p-3">
        <span className="text-sm">{item}</span><Status>{state}</Status>
      </div>;
    })}</div>
  </Card>;
}

function LiveLifecycle({ title, children }: { title: string; children: (employee: Employee) => ReactNode }) {
  const account = useEmployee();
  if (account.isPending) return <Shell title={title}><LoadingState label="Loading your live HR records…" /></Shell>;
  if (account.error || !account.data?.employee) return <Shell title={title}><ErrorState error={account.error} /></Shell>;
  return <Shell title={title}>{children(account.data.employee)}</Shell>;
}

function HRManagedNote() {
  return <section className="flex items-start gap-3 rounded-lg border bg-secondary p-4">
    <UserRoundCheck className="mt-0.5 size-5 shrink-0 text-primary" />
    <p className="text-sm text-muted-foreground">Only authorised HR/admin can verify these HR records in Payroll. Reporting managers cannot edit this checklist; HR updates appear here automatically.</p>
  </section>;
}

export function OnboardingModule() {
  return <LiveLifecycle title="Onboarding">{(employee) => {
    const checklist = employee.hr_checklist ?? {};
    const pendingDocuments = pendingHrDocuments(checklist);
    return <>
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[
        ["Employment status", employee.status || "—"],
        ["Joining date", formatDate(employee.doj)],
        ["Department", employee.department || "—"],
        ["Confirmed on", formatDate(employee.confirmed_on)],
      ].map(([label, value]) => <Card key={label}><p className="text-xs text-muted-foreground">{label}</p><p className="mt-2 break-words text-lg font-semibold">{value}</p></Card>)}</section>
      <HRManagedNote />
      {isStagedWorkflow() && pendingDocuments.length > 0 && <Card title="Upload pending documents"><PendingDocumentUpload documentTypes={pendingDocuments} /></Card>}
      {isStagedWorkflow() && <Card title="Request an onboarding update"><LifecycleRequestForm kinds={["onboarding"]} /></Card>}
      <ChecklistCard title="Joining document verification" items={joiningDocuments} values={checklist} />
      <ChecklistCard title="Onboarding checklist" items={onboardingItems} values={checklist} />
      <p className="flex items-center gap-2 text-xs text-muted-foreground"><FileCheck2 className="size-4 text-primary" />{isStagedWorkflow() ? "Uploaded files stay private in Payroll. Verification status changes only after authorised HR review." : "Verification status comes from your live Payroll employee record. No document files are stored in ESS."}</p>
    </>;
  }}</LiveLifecycle>;
}

export function ExitModule() {
  return <LiveLifecycle title="Resignation and exit">{(employee) => {
    const checklist = employee.hr_checklist ?? {};
    const recorded = hasExitRecord(employee);
    return <>
      <HRManagedNote />
      {isStagedWorkflow() && <Card title="Send a request to HR"><LifecycleRequestForm kinds={["resignation", "exit"]} /></Card>}
      {!recorded ? <Card><Empty>No resignation or exit has been recorded by HR.</Empty></Card> : <>
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[
          ["Resignation date", formatDate(employee.resignation_date)],
          ["Notice period", employee.notice_days === null ? "—" : `${employee.notice_days} days`],
          ["Last working date", formatDate(employee.exit_date)],
          ["Employment status", employee.status || "—"],
        ].map(([label, value]) => <Card key={label}><div className="flex items-center justify-between gap-2"><p className="text-xs text-muted-foreground">{label}</p><CalendarDays className="size-4 text-primary" /></div><p className="mt-2 break-words text-lg font-semibold">{value}</p></Card>)}</section>
        <ChecklistCard title="Exit clearance checklist" items={offboardingItems} values={checklist} />
        <p className="flex items-center gap-2 text-xs text-muted-foreground"><CheckCircle2 className="size-4 text-primary" />Clearance is complete only when authorised HR marks the relevant items verified in Payroll.</p>
      </>}
    </>;
  }}</LiveLifecycle>;
}
