import { createFileRoute } from "@tanstack/react-router";
import { TeamModule } from "@/components/ess/Modules";
import { essHead } from "@/lib/ess/head";
export const Route = createFileRoute("/approvals/$week")({
  head: () => essHead("Assigned approvals", "Review your assigned live Payroll requests."),
  component: () => <TeamModule approval />,
});
