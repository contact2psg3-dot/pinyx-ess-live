import { createFileRoute } from "@tanstack/react-router";
import { PayrollModule } from "@/components/ess/Modules";
import { essHead } from "@/lib/ess/head";
export const Route = createFileRoute("/payroll")({
  head: () => essHead("Payroll & salary", "Your locked and approved Pinyx Payroll payslips."),
  component: () => <PayrollModule />,
});
