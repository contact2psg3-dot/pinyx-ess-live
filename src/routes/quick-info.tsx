import { createFileRoute } from "@tanstack/react-router";
import { MoreModule } from "@/components/ess/Modules";
import { essHead } from "@/lib/ess/head";
export const Route = createFileRoute("/quick-info")({
  head: () => essHead("Quick info", "Quick access to your live Pinyx ESS services."),
  component: () => <MoreModule />,
});
