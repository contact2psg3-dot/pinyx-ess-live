import { createFileRoute } from "@tanstack/react-router";
import { LifecycleModule } from "@/components/ess/Modules";
import { essHead } from "@/lib/ess/head";
export const Route = createFileRoute("/lifecycle")({
  head: () => essHead("Employee lifecycle", "Live Payroll onboarding, document verification, resignation and exit-clearance records."),
  component: () => <LifecycleModule />,
});
