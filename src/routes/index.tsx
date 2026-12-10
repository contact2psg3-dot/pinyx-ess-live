import { createFileRoute, Navigate } from "@tanstack/react-router";
import { loginSearch } from "@/lib/ess/session-rules";
import { essHead } from "@/lib/ess/head";
import { useEssAuth } from "@/lib/ess/auth-context";

export const Route = createFileRoute("/")({
  head: () => essHead("Employee workspace", "Pinyx ESS live employee self-service workspace."),
  component: IndexRedirect,
});

function IndexRedirect() {
  const { user, loading } = useEssAuth();
  if (loading) return null;
  return user ? <Navigate to="/home" replace /> : <Navigate to="/login" search={loginSearch()} replace />;
}
