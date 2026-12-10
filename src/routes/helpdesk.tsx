import { createFileRoute } from "@tanstack/react-router";
import { HelpdeskModule } from "@/components/ess/HolidaysHelpdesk";
import { essHead } from "@/lib/ess/head";
export const Route = createFileRoute("/helpdesk")({
  head: () => essHead("HR helpdesk", "Raise and track HR helpdesk tickets."),
  component: () => <HelpdeskModule />,
});
