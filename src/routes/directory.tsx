import { createFileRoute } from "@tanstack/react-router";
import { DirectoryModule } from "@/components/ess/Modules";
import { essHead } from "@/lib/ess/head";
export const Route = createFileRoute("/directory")({
  head: () => essHead("Employee directory", "Your Payroll-assigned reporting team directory."),
  component: () => <DirectoryModule />,
});
