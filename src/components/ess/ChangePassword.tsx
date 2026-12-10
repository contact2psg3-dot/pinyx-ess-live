import { useState } from "react";
import { Navigate, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { payroll, payrollConfig } from "@/lib/payroll-client";
import { useEssAuth } from "@/lib/ess/auth-context";
import { fieldClass } from "./RequestForm";
import { loginSearch } from "@/lib/ess/session-rules";

const UNREACHABLE = "Can't reach Payroll right now. Try again.";

export function ChangePassword() {
  const { user, employeeLogin, loading, refreshEmployeeLogin } = useEssAuth();
  const [currentPassword, setCurrentPassword] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const nav = useNavigate();
  const query = useQueryClient();

  if (loading) return <p role="status" className="py-8 text-center text-sm text-muted-foreground">Checking your Payroll account…</p>;
  if (!user) return <Navigate to="/login" search={loginSearch()} replace />;
  if (!employeeLogin) return <p role="alert" className="text-sm text-destructive">Not an employee login. Sign out and ask your Payroll administrator to activate employee access.</p>;
  if (!employeeLogin.must_change_password) return <Navigate to="/home" replace />;

  async function signOut() {
    await query.cancelQueries();
    query.clear();
    await payroll.auth.signOut();
    await nav({ to: "/login", search: loginSearch(), replace: true });
  }

  return (
    <form
      className="space-y-4"
      onSubmit={async (event) => {
        event.preventDefault();
        setMessage("");
        if (password.length < 8) return setMessage("Choose a new password with at least 8 characters.");
        if (password === currentPassword) return setMessage("Your new password must be different from your current password.");
        if (password !== confirm) return setMessage("New password and confirmation do not match.");
        setBusy(true);
        try {
          if (payrollConfig.mode === "unconfigured") throw new Error(UNREACHABLE);
          const { data } = await payroll.auth.getSession();
          const token = data.session?.access_token;
          if (!token) throw new Error("Please sign out and sign in again.");
          let response: Response;
          try {
            response = await fetch(`${payrollConfig.apiOrigin}/api/public/ess/complete-password`, {
              method: "POST",
              redirect: "error",
              headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
              body: JSON.stringify({ currentPassword, password }),
            });
          } catch {
            // Network or CORS failure: keep the session and stay on this page.
            throw new Error(UNREACHABLE);
          }
          const body = (await response.json().catch(() => null)) as { error?: string; access_token?: string; refresh_token?: string } | null;
          if (response.status === 401) throw new Error("Your session expired. Please sign out and sign in again.");
          if (response.status === 400) throw new Error(body?.error || "Current (temporary) password is incorrect.");
          if (!response.ok) throw new Error(body?.error || (response.status >= 500 ? UNREACHABLE : "Password could not be changed. Please try again."));
          if (body?.access_token && body.refresh_token) {
            await payroll.auth.setSession({ access_token: body.access_token, refresh_token: body.refresh_token });
          }
          const refreshed = await refreshEmployeeLogin().catch(() => null);
          if (!refreshed || refreshed.must_change_password) throw new Error("Password saved, but Payroll has not confirmed activation yet. Try again.");
          await query.invalidateQueries();
          await nav({ to: "/home", replace: true });
        } catch (cause) {
          setMessage(cause instanceof Error ? cause.message : UNREACHABLE);
        } finally {
          setBusy(false);
        }
      }}
    >
      <div>
        <h2 className="text-lg font-semibold">Set your own password</h2>
        <p className="mt-1 text-sm text-muted-foreground">Payroll requires you to replace the temporary password before opening your workspace. If you already changed it, enter that password as the current one.</p>
      </div>
      <label className="block space-y-2 text-sm">
        Current (temporary) password
        <input aria-label="Current temporary password" required type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} className={fieldClass} />
      </label>
      <label className="block space-y-2 text-sm">
        New password
        <input aria-label="New password" required minLength={8} type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} className={fieldClass} />
      </label>
      <label className="block space-y-2 text-sm">
        Confirm new password
        <input aria-label="Confirm new password" required minLength={8} type="password" autoComplete="new-password" value={confirm} onChange={(event) => setConfirm(event.target.value)} className={fieldClass} />
      </label>
      {message && <p role="alert" className="text-sm leading-relaxed text-destructive">{message}</p>}
      <Button disabled={busy} className="w-full">{busy ? "Saving password…" : "Save password and open workspace"}</Button>
      <Button type="button" variant="ghost" className="w-full" onClick={() => void signOut()}>Sign out</Button>
      <p className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground"><ShieldCheck className="mt-0.5 size-4 shrink-0" />Your password is sent only to Pinyx Payroll. ESS never stores it.</p>
    </form>
  );
}
