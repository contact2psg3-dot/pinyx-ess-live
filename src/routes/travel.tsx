import { createFileRoute } from "@tanstack/react-router";
import { ExpensesModule } from "@/components/ess/Modules";
import { essHead } from "@/lib/ess/head";
export const Route = createFileRoute("/travel")({
  head: () => essHead("Travel", "Submit and track live travel expense claims through Pinyx Payroll approvals."),
  component: () => <ExpensesModule travel />,
});
