import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { payroll } from "@/lib/payroll-client";
import { useEssAuth } from "@/lib/ess/auth-context";
import { formatRequestType, usePayrollTeam, withLoadLimit } from "@/lib/ess/payroll-data";
import { Shell } from "./Shell";
import { useWorkflowRequests, workflowStage } from "@/lib/ess/workflow";

type Row = Record<string, unknown> & { employee_id: string };
const today = () => new Date().toISOString().slice(0, 10);

/** Reads only what Payroll lets this signed-in manager or HR see; no rows means "not shared", never zero. */
function useTeamTable(table: "daily_attendance" | "leave_opening", ids: string[]) {
  const { user } = useEssAuth();
  return useQuery({
    queryKey: ["team-dashboard", table, user?.id, ids],
    enabled: Boolean(user) && ids.length > 0,
    staleTime: 60_000,
    retry: false,
    queryFn: () => withLoadLimit((async () => {
      let q = payroll.from(table).select("*").in("employee_id", ids);
      if (table === "daily_attendance") q = q.eq("day", today());
      const result = await q;
      if (result.error) throw result.error;
      return (result.data ?? []) as Row[];
    })()),
  });
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="rounded-lg border bg-card p-4"><h2 className="mb-3 font-semibold">{title}</h2>{children}</section>;
}

const notShared = <p className="text-sm text-muted-foreground">Payroll doesn't share this with your account yet.</p>;

export function TeamDashboard() {
  const { employeeLogin } = useEssAuth();
  const team = usePayrollTeam();
  const members = (team.data ?? []).filter((m) => m.employee_id !== employeeLogin?.employee_id);
  const ids = members.map((m) => m.employee_id);
  const names = new Map(members.map((m) => [m.employee_id, `${m.name} (${m.emp_code})`]));
  const attendance = useTeamTable("daily_attendance", ids);
  const balances = useTeamTable("leave_opening", ids);
  const workflow = useWorkflowRequests();
  const pending = (workflow.data ?? []).filter((r) => r.can_decide && !r.is_own);

  return <Shell title="Team dashboard"><div className="space-y-4">
    <div className="grid gap-3 sm:grid-cols-3">
      <Card title="Team members">{team.isPending ? <p role="status" className="text-sm">Loading…</p> : team.error ? <p role="alert" className="text-sm text-destructive">Team could not be loaded.</p> : <p className="text-3xl font-semibold">{members.length}</p>}</Card>
      <Card title="Waiting for you">{workflow.isPending ? <p role="status" className="text-sm">Loading…</p> : workflow.error ? <p role="alert" className="text-sm text-destructive">Approvals could not be loaded.</p> : <p className="text-3xl font-semibold">{pending.length}</p>}</Card>
      <Card title="Marked today">{attendance.isPending && ids.length ? <p role="status" className="text-sm">Loading…</p> : attendance.error || !attendance.data?.length ? notShared : <p className="text-3xl font-semibold">{attendance.data.length} / {members.length}</p>}</Card>
    </div>

    <Card title="Pending approvals">
      {workflow.isPending ? <p role="status" className="text-sm">Loading…</p> : !pending.length ? <p className="text-sm text-muted-foreground">Nothing is waiting for your approval.</p> :
        <ul className="divide-y">{pending.slice(0, 10).map((r) => <li key={r.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 py-2 text-sm"><span className="min-w-0 truncate">{r.employee_name} · {formatRequestType(r.kind, r.payload)}</span><span className="shrink-0 text-muted-foreground">{workflowStage(r.stage)}</span></li>)}</ul>}
      <Link to="/approvals" className="mt-3 inline-block text-sm underline">Open approvals</Link>
    </Card>

    <Card title="Today's team attendance">
      {attendance.isPending && ids.length ? <p role="status" className="text-sm">Loading…</p> : attendance.error || !attendance.data?.length ? notShared :
        <ul className="divide-y">{attendance.data.map((a) => <li key={String(a["id"] ?? a.employee_id)} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 py-2 text-sm"><span className="min-w-0 truncate">{names.get(a.employee_id) ?? "Team member"}</span><span className="shrink-0">{String(a["workbook_status"] ?? a["status"] ?? "—")}</span></li>)}</ul>}
    </Card>

    <Card title="Leave balances">
      {balances.isPending && ids.length ? <p role="status" className="text-sm">Loading…</p> : balances.error || !balances.data?.length ? notShared :
        <ul className="divide-y">{balances.data.map((b, i) => <li key={i} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 py-2 text-sm"><span className="min-w-0 truncate">{names.get(b.employee_id) ?? "Team member"}</span><span className="shrink-0">{["cl", "sl", "el"].filter((k) => b[k] != null).map((k) => `${k.toUpperCase()} ${String(b[k])}`).join(" · ") || "—"}</span></li>)}</ul>}
    </Card>
  </div></Shell>;
}
