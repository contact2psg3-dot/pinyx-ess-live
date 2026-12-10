import { createFileRoute } from "@tanstack/react-router";
import { HolidaysModule } from "@/components/ess/HolidaysHelpdesk";
import { essHead } from "@/lib/ess/head";
export const Route = createFileRoute("/holidays")({
  head: () => essHead("Holiday calendar", "Your company's holiday calendar from Payroll."),
  component: () => <HolidaysModule />,
});
