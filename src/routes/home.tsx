import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, ArrowUpRight, CalendarDays, Check, Clock3, FileText, ReceiptText, Sun, Wallet } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, Shell, Status, LoadingState, ErrorState, Empty } from "@/components/ess/Shell";
import { RequestDialog } from "@/components/ess/RequestForm";
import { useAttendance, useEmployee, useLeave, useOwnRequestHistory, formatDate, formatRequestType } from "@/lib/ess/payroll-data";
import { essHead } from "@/lib/ess/head";
import { isAwaitingDecision, requestStatus } from "@/lib/ess/workflow";
import { formatAttendanceTime } from "@/lib/payroll-rules";

export const Route = createFileRoute("/home")({
  head: () => essHead("Home", "Your live Pinyx employee workspace for attendance, leave, payslips and requests."),
  component: HomePage,
});

function HomePage() {
  const account = useEmployee();
  const attendance = useAttendance();
  const leave = useLeave();
  const requests = useOwnRequestHistory();
  const [dialog, setDialog] = useState<"Attendance" | "">("");
  const employee = account.data?.employee;
  const pending = requests.data?.filter(isAwaitingDecision).length;
  const opening = leave.data?.opening;
  const openingTotal = opening ? opening.cl + opening.sl + opening.el + opening.comp_off : null;
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const todayAttendance = attendance.data?.daily.find((record) => record.day === today);

  if (account.isLoading) return <Shell><LoadingState label="Loading your live employee workspace…" /></Shell>;
  if (account.error || !employee) return <Shell><ErrorState error={account.error} /><div className="flex flex-wrap justify-center gap-3"><Button onClick={() => void account.refetch()} disabled={account.isFetching}>{account.isFetching ? "Trying again…" : "Try again"}</Button><Button variant="outline" asChild><a href="/diagnose">App check</a></Button></div></Shell>;

  return <Shell>
    <section className="rounded-lg bg-primary p-5 text-primary-foreground sm:p-7">
      <div className="flex flex-wrap items-center gap-4"><span className="grid size-14 shrink-0 place-items-center rounded-lg bg-primary-foreground/15 text-xl font-bold">{employee.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("")}</span><div className="min-w-0 flex-1"><p className="flex items-center gap-2 text-xs text-primary-foreground/85"><Sun className="size-4 shrink-0" />{now.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}</p><h1 className="mt-1 break-words text-2xl font-semibold sm:text-3xl">{employee.name}</h1><p className="mt-1 text-sm text-primary-foreground/85">{employee.designation ?? "Employee"} · {employee.emp_code}</p></div><Button variant="secondary" asChild><Link to="/profile">My profile<ArrowUpRight /></Link></Button></div>
      <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-primary-foreground/20 pt-4 sm:grid-cols-3">{[["Department", employee.department], ["Reporting manager", employee.reporting_manager], ["Company", account.data?.company?.name]].map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-xs text-primary-foreground/80">{label}</dt><dd className="mt-1 break-words text-sm font-medium">{value || "—"}</dd></div>)}</dl>
    </section>
    <section className="flex flex-wrap items-center justify-between gap-4 rounded-lg border bg-card p-5"><div><h2 className="flex items-center gap-2 text-sm font-semibold"><Clock3 className="size-4 text-primary" />Today’s attendance</h2><p className="mt-2 text-xl font-semibold">{todayAttendance?.in_time ? formatAttendanceTime(todayAttendance.in_time) : attendance.isPending ? "Loading…" : attendance.error ? "Attendance unavailable" : "No check-in recorded"}</p><p className="mt-1 text-xs text-muted-foreground">Recorded check-in</p></div><Button asChild><Link to="/attendance">Open attendance<ArrowRight /></Link></Button></section>
    <section><h2 className="mb-3 text-base font-semibold">Workspace overview</h2><div className="grid grid-cols-2 gap-3 xl:grid-cols-4">{[
      { label: "Recent attendance", path: "/attendance" as const, value: attendance.data?.daily.filter((record) => record.day.startsWith(today.slice(0, 7))).length ?? "—", sub: "Records this month", icon: Check },
      { label: "Opening leave balance", path: "/leave" as const, value: openingTotal?.toString() ?? "—", sub: opening ? `As of ${formatDate(opening.as_of)}` : "No opening assigned", icon: CalendarDays },
      { label: "Open requests", path: "/requests" as const, value: pending ?? "—", sub: "Awaiting approval", icon: Clock3 },
      { label: "Payslips", path: "/payroll" as const, value: "Download", sub: "View or download payslip", icon: Wallet },
    ].map(({ label, value, sub, path, icon: I }) => <Link to={path} key={label} className="min-w-0 rounded-lg border bg-card p-4 hover:border-primary/40"><div className="flex items-center justify-between gap-2"><span className="text-xs text-muted-foreground">{label}</span><I className="size-4 shrink-0 text-primary" /></div><p className="mt-2 text-xl font-semibold">{value}</p><p className="mt-1 text-[11px] text-muted-foreground">{sub}</p></Link>)}</div></section>
    <section><h2 className="mb-3 text-base font-semibold">Quick actions</h2><div className="grid grid-cols-2 gap-3 sm:grid-cols-4"><Button asChild variant="outline" className="h-14 justify-start whitespace-normal bg-card px-3 text-left"><Link to="/leave/apply"><CalendarDays className="text-primary" />Apply leave</Link></Button><Button variant="outline" className="h-14 justify-start whitespace-normal bg-card px-3 text-left" onClick={() => setDialog("Attendance")}><Clock3 className="text-primary" />Correct attendance</Button><Button asChild variant="outline" className="h-14 justify-start whitespace-normal bg-card px-3 text-left"><Link to="/payroll"><FileText className="text-primary" />View payslip</Link></Button><Button asChild variant="outline" className="h-14 justify-start whitespace-normal bg-card px-3 text-left"><Link to="/expenses"><ReceiptText className="text-primary" />Expense claims</Link></Button></div></section>
    <div className="grid gap-5 xl:grid-cols-2"><Card title="Recent attendance">{attendance.isPending && <p role="status" className="text-sm text-muted-foreground">Loading attendance…</p>}{attendance.error && <p role="alert" className="text-sm text-destructive">{attendance.error.message}</p>}{!attendance.isPending && !attendance.error && !attendance.data?.daily.length && <Empty>No attendance records yet.</Empty>}<div className="divide-y">{attendance.data?.daily.slice(0, 7).map((record) => <div key={record.id} className="flex items-center justify-between py-3 text-sm"><span>{formatDate(record.day)}</span><Status>{record.workbook_status ?? record.status}</Status></div>)}</div><Button variant="link" className="px-0" asChild><Link to="/attendance">View attendance<ArrowRight /></Link></Button></Card><Card title="My recent requests">{requests.isPending && <p role="status" className="text-sm text-muted-foreground">Loading requests…</p>}{requests.error && <p role="alert" className="text-sm text-destructive">{requests.error.message}</p>}{!requests.isPending && !requests.error && !requests.data?.length && <Empty>No requests yet.</Empty>}<div className="divide-y">{requests.data?.slice(0, 5).map((request) => <div key={request.id} className="flex items-center justify-between gap-3 py-3 text-sm"><div><p className="font-medium">{formatRequestType(request.kind, request.payload)}</p><p className="mt-1 text-xs text-muted-foreground">{formatDate(request.created_at)}</p></div><Status>{requestStatus(request)}</Status></div>)}</div><Button variant="link" className="px-0" asChild><Link to="/requests">View all requests<ArrowRight /></Link></Button></Card></div>
    <RequestDialog kind={dialog} open={!!dialog} onClose={() => setDialog("")} />
  </Shell>;
}
