import { createFileRoute } from "@tanstack/react-router";
import { ExitModule } from "@/components/ess/Lifecycle";
import { essHead } from "@/lib/ess/head";
export const Route = createFileRoute("/exit")({
  head: () => essHead("Resignation and exit", "Your live Payroll resignation, notice, last-working-date and HR exit-clearance records."),
  component: () => <ExitModule />,
});
