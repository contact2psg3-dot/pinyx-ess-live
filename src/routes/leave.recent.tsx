import { createFileRoute } from "@tanstack/react-router";
import { Shell, Card } from "@/components/ess/Shell";
import { Requests } from "@/components/ess/Modules";
import { essHead } from "@/lib/ess/head";
export const Route = createFileRoute("/leave/recent")({
  head: () => essHead("Leave history", "Your live leave requests and approval history."),
  component: () => <Shell title="Leave history" back><Card><Requests kind="Leave" /></Card></Shell>,
});
