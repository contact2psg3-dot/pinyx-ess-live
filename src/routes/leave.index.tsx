import { createFileRoute } from "@tanstack/react-router";
import { LeaveModule } from "@/components/ess/Modules";
import { essHead } from "@/lib/ess/head";
export const Route = createFileRoute("/leave/")({
  head: () => essHead("Leave", "Live opening leave balances and leave approvals in Pinyx ESS."),
  component: () => <LeaveModule />,
});
