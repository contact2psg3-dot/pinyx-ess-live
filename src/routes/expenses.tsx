import { createFileRoute } from "@tanstack/react-router";
import { ExpensesModule } from "@/components/ess/Modules";
import { essHead } from "@/lib/ess/head";
export const Route = createFileRoute("/expenses")({
  head: () => essHead("Expenses", "Submit reimbursement claims and track their Payroll approval status in Pinyx ESS."),
  component: () => <ExpensesModule />,
});
