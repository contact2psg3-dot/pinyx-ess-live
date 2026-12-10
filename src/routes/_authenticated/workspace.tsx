import { createFileRoute, Navigate } from "@tanstack/react-router";
import { essHead } from "@/lib/ess/head";

export const Route = createFileRoute("/_authenticated/workspace")({
  head: () => essHead("Employee workspace", "Your live Pinyx Payroll employee workspace."),
  component: () => <Navigate to="/home" replace />,
});
