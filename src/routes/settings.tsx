import { createFileRoute } from "@tanstack/react-router";
import { SettingsModule } from "@/components/ess/Modules";
import { essHead } from "@/lib/ess/head";
export const Route = createFileRoute("/settings")({
  head: () => essHead("Settings", "Your live Payroll employee account details."),
  component: () => <SettingsModule />,
});
