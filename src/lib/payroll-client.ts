import { createClient } from "@supabase/supabase-js";
import { payrollEnvironment } from "./ess/payroll-environment";

// A stalled data request must end in an error, never an endless "Loading…" screen.
// Sign-in requests (/auth/v1/: sign-in, token refresh, password change) are left alone:
// cutting a token refresh short could look like a sign-out.
const PAYROLL_REQUEST_TIMEOUT_MS = 20_000;

function payrollFetch(input: RequestInfo | URL, init?: RequestInit) {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (url.includes("/auth/v1/")) return fetch(input, init);
  // Manual controller so older phones without AbortSignal.timeout/any still work.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error("Payroll took too long to respond.")), PAYROLL_REQUEST_TIMEOUT_MS);
  const outer = init?.signal;
  if (outer) {
    if (outer.aborted) controller.abort(outer.reason);
    else outer.addEventListener("abort", () => controller.abort(outer.reason), { once: true });
  }
  return fetch(input, { ...init, signal: controller.signal }).finally(() => clearTimeout(timer));
}

export const payrollConfig = payrollEnvironment();
export const payroll = createClient(
  payrollConfig.mode === "unconfigured" ? "http://localhost" : payrollConfig.url,
  payrollConfig.mode === "unconfigured" ? "staging-not-configured" : payrollConfig.key,
  {
    auth: {
      storageKey: payrollConfig.mode === "unconfigured" ? "pinyx-ess-staging-disabled" : payrollConfig.storageKey,
      persistSession: payrollConfig.mode !== "unconfigured",
      autoRefreshToken: payrollConfig.mode !== "unconfigured",
      detectSessionInUrl: payrollConfig.mode !== "unconfigured",
    },
    global: { fetch: payrollConfig.mode === "unconfigured" ? () => Promise.reject(new Error("Payroll staging is not configured.")) : payrollFetch },
  },
);
