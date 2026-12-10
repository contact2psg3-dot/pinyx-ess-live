import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Shell, Card } from "@/components/ess/Shell";
import { RequestForm } from "@/components/ess/RequestForm";
import { essHead } from "@/lib/ess/head";
export const Route = createFileRoute("/leave/apply")({
  head: () => essHead("Apply leave", "Submit a leave request for Payroll approval."),
  component: ApplyLeave,
});
function ApplyLeave() {
  const nav = useNavigate();
  return <Shell title="Apply leave" back><div className="max-w-2xl"><Card><RequestForm kind="Leave" onDone={() => nav({ to: "/leave/recent" })} /></Card></div></Shell>;
}
