import { createFileRoute, Link } from "@tanstack/react-router";
import { UserCircle, X } from "lucide-react";
import { useEmployee } from "@/lib/ess/payroll-data";

export const Route = createFileRoute("/id-card")({
  head: () => ({ meta: [
    { title: "ID Card — Pinyx ESS" }, { name: "description", content: "Your live digital employee ID card." },
    { property: "og:title", content: "ID Card — Pinyx ESS" }, { property: "og:description", content: "Your live digital employee ID card." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: IdCard,
});

function IdCard() {
  const account = useEmployee();
  const employee = account.data?.employee;
  if (account.isLoading) return <div className="grid min-h-screen place-items-center text-sm text-muted-foreground">Loading employee ID…</div>;
  if (account.error || !employee) return <div role="alert" className="grid min-h-screen place-items-center p-5 text-sm text-destructive">{account.error?.message ?? "Employee profile unavailable"}</div>;
  const rows = [["Gender", employee.gender], ["Department", employee.department], ["Designation", employee.designation], ["Status", employee.status]];
  return <div className="mx-auto flex min-h-screen max-w-md items-center p-5"><div className="relative w-full overflow-hidden rounded-2xl bg-card text-center shadow-lg"><Link to="/home" aria-label="Close" className="absolute right-3 top-3 text-primary-foreground"><X /></Link><div className="bg-primary px-4 pb-14 pt-6 font-bold text-primary-foreground">{account.data?.company?.name ?? "Pinyx Payroll"}</div><UserCircle className="mx-auto -mt-12 size-24 rounded-full bg-card text-muted-foreground" /><div className="mt-2 text-xl font-bold">{employee.name}</div><div className="text-muted-foreground">{employee.emp_code}</div><dl className="mt-4 space-y-2 px-6 text-sm">{rows.map(([key, value]) => <div key={key}><dt className="text-muted-foreground">{key}</dt><dd className="font-semibold">{value || "—"}</dd></div>)}</dl><p className="my-5 text-xs text-muted-foreground">Live Payroll employee identity</p></div></div>;
}
