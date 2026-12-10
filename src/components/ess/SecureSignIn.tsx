import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { payroll } from "@/lib/payroll-client";
import { companyIdFromInput, employeeLoginEmail, postLoginPath } from "@/lib/payroll-rules";
import { rememberShortCode, resolveCompanyId } from "@/lib/ess/company-id";
import { lastCompany, loginSearch, logAuthEvent, rememberCompany } from "@/lib/ess/session-rules";
import { useEssAuth } from "@/lib/ess/auth-context";
import { fieldClass } from "./RequestForm";

function signInFailure(error: unknown) {
  const detail = error instanceof Error ? error.message : "";
  if (/invalid login credentials|invalid credentials/i.test(detail)) {
    return "Company ID, Employee Code or password is incorrect. Check the credentials issued by Payroll.";
  }
  if (/failed to fetch|network|load failed/i.test(detail)) {
    return "Payroll could not be reached. Check your internet connection and try again.";
  }
  return detail || "Sign-in failed. Please try again.";
}

export function SecureSignIn({ initialCompany = "" }: { initialCompany?: string }) {
  const { user, employeeLogin, loading } = useEssAuth();
  const [companyId, setCompanyId] = useState(() => companyIdFromInput(initialCompany));
  const [employeeCode, setEmployeeCode] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const nav = useNavigate();
  const query = useQueryClient();
  // Prefill the last Company ID used on this device (read after hydration).
  useEffect(() => {
    if (!initialCompany) {
      const saved = lastCompany();
      if (saved) setCompanyId((current) => current || saved);
    }
  }, [initialCompany]);

  if (loading) return <p className="text-center text-sm text-muted-foreground">Checking sign-in…</p>;
  if (user && employeeLogin?.must_change_password) return <Navigate to="/change-password" replace />;
  if (user)
    return (
      <div className="space-y-3">
        <p className="text-sm">Your employee session is active.</p>
        <Button asChild className="w-full">
          <Link to="/home">Open employee workspace</Link>
        </Button>
        <Button
          variant="outline"
          className="w-full"
          onClick={async () => {
            await query.cancelQueries();
            query.clear();
            await payroll.auth.signOut();
            await nav({ to: "/login", search: loginSearch(), replace: true });
          }}
        >
          Sign out
        </Button>
      </div>
    );

  return (
    <form
      className="space-y-4"
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        setMessage("");
        try {
          await query.cancelQueries();
          query.clear();
          const fullCompanyId = await resolveCompanyId(companyId);
          const result = await payroll.auth.signInWithPassword({
            email: employeeLoginEmail(fullCompanyId, employeeCode),
            password,
          });
          if (result.error) throw result.error;
          if (!result.data.user) throw new Error("Payroll did not return an employee session. Please try again.");
          const login = await payroll
            .from("employee_logins")
            .select("user_id,must_change_password")
            .eq("user_id", result.data.user.id)
            .maybeSingle();
          if (login.error) throw new Error("Signed in, but Payroll could not confirm employee access. Check your internet connection and try again.");
          if (!login.data) {
            logAuthEvent("SIGNED_OUT_BY_APP", "no employee login for this account");
            await payroll.auth.signOut({ scope: "local" });
            throw new Error("Not an employee login. Ask your Payroll administrator to activate employee access.");
          }
          rememberCompany(companyId);
          void rememberShortCode(companyId, fullCompanyId).then((code) => { if (code) rememberCompany(code); });
          await query.invalidateQueries();
          await nav({ to: postLoginPath(login.data) });
        } catch (error) {
          setMessage(signInFailure(error));
        } finally {
          setBusy(false);
        }
      }}
    >
      <h2 className="text-lg font-semibold">Employee sign-in</h2>
      <label className="block space-y-2 text-sm">
        Company ID
        <input
          required
          autoFocus
          autoComplete="organization"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="e.g. FP"
          value={companyId}
          onChange={(event) => setCompanyId(companyIdFromInput(event.target.value))}
          className={fieldClass}
        />
      </label>
      <label className="block space-y-2 text-sm">
        Employee Code
        <input
          required
          autoComplete="username"
          value={employeeCode}
          onChange={(event) => setEmployeeCode(event.target.value)}
          className={fieldClass}
        />
      </label>
      <label className="block space-y-2 text-sm">
        Password
        <input
          required
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className={fieldClass}
        />
      </label>
      {message && (
        <p role="alert" className="text-sm text-destructive">
          {message}
        </p>
      )}
      <Button disabled={busy} className="w-full">
        {busy ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}
