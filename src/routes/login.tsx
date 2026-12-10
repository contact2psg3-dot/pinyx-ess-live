import { createFileRoute } from "@tanstack/react-router";
import { ShieldCheck } from "lucide-react";
import { essHead } from "@/lib/ess/head";
import { SecureSignIn } from "@/components/ess/SecureSignIn";

export const Route = createFileRoute("/login")({
  validateSearch: (search: Record<string, unknown>) => ({
    company: typeof search["company"] === "string" && search["company"].trim() ? search["company"].trim() : undefined,
  }),
  head: () => essHead("Employee sign in", "Sign in to Pinyx ESS with your Payroll employee credentials."),
  component: Login,
});

function Login() {
  const { company } = Route.useSearch();
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="flex items-center justify-between border-b bg-card px-6 py-5 sm:px-12">
        <div className="flex items-center gap-3">
          <span className="grid size-9 place-items-center rounded-md bg-primary text-xl font-bold text-primary-foreground">p</span>
          <span className="text-xl font-bold">PINYX <span className="text-primary">ESS</span></span>
        </div>
        <span className="text-xs text-muted-foreground">Employee workspace</span>
      </header>
      <main className="flex flex-1 flex-col items-center justify-center px-5 py-12">
        <div className="mb-7 text-center">
          <span className="inline-flex rounded bg-secondary px-3 py-1 text-xs font-medium text-primary">Your work. Your workspace.</span>
          <h1 className="mt-4 text-3xl font-semibold">Welcome back.</h1>
        </div>
        <section className="w-full max-w-[420px] rounded-lg border bg-card p-7 shadow-sm">
          <SecureSignIn key={company ?? ""} initialCompany={company ?? ""} />
        </section>
        <p className="mt-6 flex items-center gap-2 text-xs text-muted-foreground">
          <ShieldCheck className="size-4" />Live employee records · Protected by Payroll access rules
        </p>
      </main>
      <footer className="px-5 pb-6 text-center text-xs text-muted-foreground">© 2026 PINYX · Employee Self-Service</footer>
    </div>
  );
}
