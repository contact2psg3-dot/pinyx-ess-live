import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import type { User } from "@supabase/supabase-js";
import { payroll, payrollConfig } from "@/lib/payroll-client";
import type { EmployeeLogin } from "@/lib/payroll-types";
import { EssAuthContext } from "@/lib/ess/auth-context";
import { needsPasswordChange } from "@/lib/payroll-rules";
import { isDefiniteAuthError, loginSearch, logAuthEvent } from "@/lib/ess/session-rules";

const UNREACHABLE = "Can't reach Payroll right now.";

export function EssAuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [employeeLogin, setEmployeeLogin] = useState<EmployeeLogin | null>(null);
  const [loading, setLoading] = useState(true);
  const [loginError, setLoginError] = useState<string | null>(null);
  const userIdRef = useRef<string | null>(null);
  const revisionRef = useRef(0);
  const query = useQueryClient();
  const router = useRouter();

  // Start-up progress for the App check report (no personal data).
  const mark = (stage: string) => { try { localStorage.setItem("ess-boot", `${new Date().toISOString()} ${stage}`); } catch { /* storage unavailable */ } };
  useEffect(() => { mark("app started, checking saved sign-in"); }, []);
  useEffect(() => { if (!loading) mark("ready"); }, [loading]);

  const signOutFor = useCallback(async (reason: string) => {
    logAuthEvent("SIGNED_OUT_BY_APP", reason);
    await payroll.auth.signOut({ scope: "local" }).catch(() => undefined);
  }, []);

  /** Confirms the signed-in account is an employee login. Only a definite "no" signs out. */
  const validate = useCallback(async (nextUser: User | null) => {
    const current = ++revisionRef.current;
    const switchedAccount = userIdRef.current !== nextUser?.id;
    userIdRef.current = nextUser?.id ?? null;
    if (!nextUser) {
      setUser(null); setEmployeeLogin(null); setLoginError(null); setLoading(false);
      return;
    }
    if (switchedAccount) { setEmployeeLogin(null); setLoading(true); }
    setUser(nextUser);
    let result: { data: unknown; error: unknown };
    try {
      result = await payroll
        .from("employee_logins")
        .select("user_id,employee_id,client_id,login_code,must_change_password")
        .eq("user_id", nextUser.id)
        .maybeSingle();
    } catch (cause) {
      result = { data: null, error: cause };
    }
    if (current !== revisionRef.current) return;
    if (!result.error && !result.data) {
      await signOutFor("no employee login for this account");
      setUser(null); setEmployeeLogin(null); setLoginError(null); setLoading(false);
      return;
    }
    if (result.error) {
      if (isDefiniteAuthError(result.error)) {
        await signOutFor("Payroll says the saved sign-in is no longer valid");
        setUser(null); setEmployeeLogin(null); setLoginError(null); setLoading(false);
        return;
      }
      logAuthEvent("ACCESS_CHECK_FAILED", (result.error as { message?: string })?.message?.slice(0, 120));
      setLoginError(UNREACHABLE);
      setLoading(false);
      return;
    }
    const record = result.data as EmployeeLogin;
    setEmployeeLogin({ ...record, must_change_password: needsPasswordChange(record) });
    setLoginError(null);
    setLoading(false);
  }, [signOutFor]);

  const retry = useCallback(() => {
    setLoginError(null);
    void payroll.auth.getSession().then(({ data, error }) => {
      if (error && !isDefiniteAuthError(error)) throw error;
      return validate(data.session?.user ?? null);
    }).catch(() => setLoginError(UNREACHABLE));
  }, [validate]);

  useEffect(() => {
    if (payrollConfig.mode === "unconfigured") { setLoading(false); return; }
    let active = true;
    const { data } = payroll.auth.onAuthStateChange((event, session) => {
      if (event === "TOKEN_REFRESHED" || event === "INITIAL_SESSION") return;
      // Run outside the sign-in callback: calling Payroll inside it can lock up start-up.
      setTimeout(() => {
        if (!active) return;
        if (event === "SIGNED_OUT") {
          logAuthEvent("SIGNED_OUT");
          void query.cancelQueries().then(() => query.clear());
          void validate(null).then(() => router.navigate({ to: "/login", search: loginSearch(), replace: true }));
          return;
        }
        // Password set in this or another ESS window: re-check so the password screen clears everywhere.
        if (event === "USER_UPDATED" && session?.user) {
          void validate(session.user);
          return;
        }
        // SIGNED_IN also fires whenever the window regains focus: only a different account matters.
        if (event === "SIGNED_IN" && session?.user && session.user.id !== userIdRef.current) {
          logAuthEvent("SIGNED_IN");
          void validate(session.user).then(() => {
            void router.invalidate();
            void query.invalidateQueries();
          });
        }
      }, 0);
    });
    // Never keep the loading screen up because Payroll is slow; keep the session either way.
    const fallback = setTimeout(() => {
      if (!active) return;
      setLoading((still) => {
        if (still) { logAuthEvent("ACCESS_CHECK_SLOW"); setLoginError((e) => e ?? UNREACHABLE); }
        return false;
      });
    }, 8000);
    // The saved sign-in is read locally; Payroll then confirms employee access.
    payroll.auth
      .getSession()
      .then(({ data: result, error }) => {
        if (!active) return;
        if (error && !isDefiniteAuthError(error)) throw error;
        void validate(result.session?.user ?? null);
      })
      .catch(() => { if (active) { setLoading(false); } });
    return () => {
      active = false;
      clearTimeout(fallback);
      data.subscription.unsubscribe();
    };
  }, [query, router, validate]);

  // Answer App check's "how many ESS windows are open" ping.
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const channel = new BroadcastChannel("ess-windows");
    channel.onmessage = (message) => { if (message.data === "ping") channel.postMessage("pong"); };
    return () => channel.close();
  }, []);

  const refreshEmployeeLogin = useCallback(async () => {
    const { data: auth } = await payroll.auth.getSession();
    const current = auth.session?.user ?? null;
    if (!current) {
      setUser(null);
      setEmployeeLogin(null);
      return null;
    }
    const result = await payroll
      .from("employee_logins")
      .select("user_id,employee_id,client_id,login_code,must_change_password")
      .eq("user_id", current.id)
      .maybeSingle();
    if (result.error) throw result.error;
    const raw = (result.data as EmployeeLogin | null) ?? null;
    const record = raw ? { ...raw, must_change_password: needsPasswordChange(raw) } : null;
    userIdRef.current = current.id;
    setUser(current);
    setEmployeeLogin(record);
    setLoginError(null);
    setLoading(false);
    return record;
  }, []);

  return (
    <EssAuthContext.Provider value={{ user, employeeLogin, loading, loginError, retry, refreshEmployeeLogin }}>
      {children}
    </EssAuthContext.Provider>
  );
}
