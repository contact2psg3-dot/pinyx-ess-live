import { createFileRoute } from "@tanstack/react-router";
import { DocumentsModule } from "@/components/ess/Modules";
import { essHead } from "@/lib/ess/head";
export const Route = createFileRoute("/documents")({
  head: () => essHead("My documents", "Your issued Payroll tax documents in Pinyx ESS."),
  component: () => <DocumentsModule />,
});
