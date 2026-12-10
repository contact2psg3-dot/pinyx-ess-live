import { createFileRoute } from "@tanstack/react-router";
import { WorkspaceFaq } from "@/components/ess/WorkspaceGuide";
import { essHead } from "@/lib/ess/head";
export const Route = createFileRoute("/faq")({
  head: () => essHead("Frequently asked questions", "Answers about Pinyx ESS attendance, leave, payslips and profiles."),
  component: WorkspaceFaq,
});
