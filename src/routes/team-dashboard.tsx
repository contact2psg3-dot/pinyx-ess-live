import { createFileRoute } from "@tanstack/react-router";
import { TeamDashboard } from "@/components/ess/TeamDashboard";
import { essHead } from "@/lib/ess/head";
export const Route = createFileRoute("/team-dashboard")({
  head: () => essHead("Team dashboard", "Team attendance, leave balances and pending approvals from Pinyx Payroll."),
  component: () => <TeamDashboard />,
});
