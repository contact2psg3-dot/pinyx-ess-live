import { createFileRoute } from "@tanstack/react-router";
import { ProfileModule } from "@/components/ess/Modules";
import { essHead } from "@/lib/ess/head";
export const Route = createFileRoute("/self-service")({
  head: () => essHead("Self service", "Your live Payroll employee self-service profile."),
  component: () => <ProfileModule />,
});
