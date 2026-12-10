import { createFileRoute } from "@tanstack/react-router";
import { TaxModule } from "@/components/ess/Modules";
import { essHead } from "@/lib/ess/head";
export const Route = createFileRoute("/tax")({
  head: () => essHead("Tax & investments", "Your issued tax documents and Payroll declaration requests."),
  component: () => <TaxModule />,
});
