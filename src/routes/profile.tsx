import { createFileRoute } from "@tanstack/react-router";
import { ProfileModule } from "@/components/ess/Modules";
import { essHead } from "@/lib/ess/head";
export const Route = createFileRoute("/profile")({
  head: () => essHead("My profile", "View the employee profile maintained in Pinyx Payroll."),
  component: () => <ProfileModule />,
});
