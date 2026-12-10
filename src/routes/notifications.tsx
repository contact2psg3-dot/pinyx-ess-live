import { createFileRoute } from "@tanstack/react-router";
import { NotificationsModule } from "@/components/ess/Modules";
import { essHead } from "@/lib/ess/head";
export const Route = createFileRoute("/notifications")({
  head: () => essHead("Notifications", "Your live Payroll request activity."),
  component: () => <NotificationsModule />,
});
