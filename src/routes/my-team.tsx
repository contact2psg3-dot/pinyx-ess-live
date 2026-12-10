import { createFileRoute } from "@tanstack/react-router";
import { TeamModule } from "@/components/ess/Modules";
import { essHead } from "@/lib/ess/head";
export const Route = createFileRoute("/my-team")({
  head: () => essHead("My team", "Your Payroll-assigned reporting team and approvals."),
  component: () => <TeamModule />,
});
