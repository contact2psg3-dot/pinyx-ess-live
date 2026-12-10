import { createFileRoute } from "@tanstack/react-router";
import { ComingSoon } from "@/components/ess/Shell";
import { essHead } from "@/lib/ess/head";

export const Route = createFileRoute("/access-control")({
  head: () => essHead("People and access", "Employee sign-ins and reporting assignments are managed in Pinyx Payroll."),
  component: () => <ComingSoon title="People and access" detail="Ask your Payroll administrator to manage employee sign-ins, approver assignments or permissions. These are not editable in ESS." />,
});
