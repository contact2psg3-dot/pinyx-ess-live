import { createFileRoute } from "@tanstack/react-router";
import { Requests } from "@/components/ess/Modules";
import { Shell, Card } from "@/components/ess/Shell";
import { essHead } from "@/lib/ess/head";
export const Route = createFileRoute("/requests")({
  head: () => essHead("My requests", "Track your live Payroll requests and approval history."),
  component: () => <Shell title="My requests"><Card><Requests /></Card></Shell>,
});
