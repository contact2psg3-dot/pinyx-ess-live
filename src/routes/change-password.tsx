import { createFileRoute } from "@tanstack/react-router";
import { ChangePassword } from "@/components/ess/ChangePassword";
import { essHead } from "@/lib/ess/head";

export const Route = createFileRoute("/change-password")({
  head: () => essHead("Change employee password", "Replace your Payroll-issued temporary password before opening Pinyx ESS."),
  component: ChangePasswordPage,
});

function ChangePasswordPage() {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="flex items-center justify-between border-b bg-card px-6 py-5 sm:px-12">
        <div className="flex items-center gap-3">
          <span className="grid size-9 place-items-center rounded-md bg-primary text-xl font-bold text-primary-foreground">p</span>
          <span className="text-xl font-bold">PINYX <span className="text-primary">ESS</span></span>
        </div>
        <span className="text-xs text-muted-foreground">Employee account security</span>
      </header>
      <main className="flex flex-1 items-center justify-center px-5 py-12">
        <section className="w-full max-w-[440px] rounded-lg border bg-card p-7 shadow-sm">
          <ChangePassword />
        </section>
      </main>
    </div>
  );
}
