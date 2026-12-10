import { createFileRoute } from "@tanstack/react-router";
import { TeamModule } from "@/components/ess/Modules";
import { essHead } from "@/lib/ess/head";
export const Route = createFileRoute("/approvals/")({
  head: () => essHead("Approvals", "Review requests assigned through Pinyx Payroll."),
  component: () => <TeamModule approval />,
});
