import { createFileRoute } from "@tanstack/react-router";
import { MoreModule } from "@/components/ess/Modules";
import { essHead } from "@/lib/ess/head";
export const Route = createFileRoute("/more")({
  head: () => essHead("More", "More live Pinyx ESS employee services."),
  component: () => <MoreModule />,
});
