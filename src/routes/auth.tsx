import { createFileRoute, Navigate } from "@tanstack/react-router";
import { loginSearch } from "@/lib/ess/session-rules";
import { essHead } from "@/lib/ess/head";
export const Route = createFileRoute("/auth")({
  head: () => essHead("Employee sign in", "Sign in with your Pinyx Payroll employee credentials."),
  component: () => <Navigate to="/login" search={loginSearch()} replace />,
});
