import { createFileRoute } from "@tanstack/react-router";
import { UpdatesModule } from "@/components/ess/Modules";
import { essHead } from "@/lib/ess/head";
export const Route = createFileRoute("/updates")({
  head: () => essHead("Company updates", "Company updates are coming soon to Pinyx ESS."),
  component: () => <UpdatesModule />,
});
