import { createFileRoute } from "@tanstack/react-router";
import { OnboardingModule } from "@/components/ess/Lifecycle";
import { essHead } from "@/lib/ess/head";
export const Route = createFileRoute("/onboarding")({
  head: () => essHead("Onboarding", "Your live Payroll joining details, document verification and HR onboarding checklist."),
  component: () => <OnboardingModule />,
});
