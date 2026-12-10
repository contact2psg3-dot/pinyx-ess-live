import { createFileRoute, Navigate } from "@tanstack/react-router";
import { loginSearch } from "@/lib/ess/session-rules";
import { essHead } from "@/lib/ess/head";

export const Route = createFileRoute("/reset-password")({
  head: () => essHead("Employee sign in", "Payroll employee credentials are managed by your employer."),
  component: () => <Navigate to="/login" search={loginSearch()} replace />,
});
