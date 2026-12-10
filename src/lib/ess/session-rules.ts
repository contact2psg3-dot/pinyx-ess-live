// Session rules shared by sign-in, the auth provider and App check. Never stores passwords or tokens.

const LAST_COMPANY_KEY = "ess-last-company";
const COMPANY_CODES_KEY = "ess-company-codes";
const AUTH_LOG_KEY = "ess-auth-log";

function store() {
  try { return typeof localStorage === "undefined" ? null : localStorage; } catch { return null; }
}

/** Company ID exactly as the employee typed it last time (short code or full ID). */
export function lastCompany() {
  return store()?.getItem(LAST_COMPANY_KEY)?.trim() ?? "";
}
export function rememberCompany(value: string) {
  const v = value.trim();
  if (v) store()?.setItem(LAST_COMPANY_KEY, v);
}

/** /login search that never carries an empty company value. */
export function loginSearch(company = lastCompany()) {
  const value = company.trim();
  return { company: value || undefined };
}

/** Short Company IDs (like "FP") this device has already matched to Payroll's full company ID. */
export function knownCompanyId(code: string): string | null {
  try {
    const map = JSON.parse(store()?.getItem(COMPANY_CODES_KEY) ?? "{}") as Record<string, string>;
    return map[code.trim().toUpperCase()] ?? null;
  } catch { return null; }
}
export function rememberCompanyCode(code: string, companyId: string) {
  const key = code.trim().toUpperCase();
  if (!key) return;
  try {
    const map = JSON.parse(store()?.getItem(COMPANY_CODES_KEY) ?? "{}") as Record<string, string>;
    map[key] = companyId.toLowerCase();
    store()?.setItem(COMPANY_CODES_KEY, JSON.stringify(map));
  } catch { /* storage unavailable */ }
}

/**
 * Only a definite answer from Payroll's sign-in service ends a session. Slow networks,
 * timeouts and server errors must keep the employee signed in (the saved sign-in is shared
 * by the installed app and every tab, so one window signing out logs out all of them).
 */
export function isDefiniteAuthError(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const e = error as { name?: string; message?: string; status?: number; code?: string };
  if (e.name === "AuthSessionMissingError") return true;
  const text = `${e.code ?? ""} ${e.message ?? ""}`;
  if (/refresh[_ ]token[_ ](not[_ ]found|already[_ ]used)|invalid refresh token|session[_ ](missing|not[_ ]found)|user[_ ]not[_ ]found|user from sub claim in jwt does not exist/i.test(text)) return true;
  return false;
}

export type AuthLogEntry = { event: string; time: string; window: "installed app" | "browser tab"; reason?: string };

export function logAuthEvent(event: string, reason?: string) {
  const s = store();
  if (!s) return;
  let installed = false;
  try { installed = matchMedia("(display-mode: standalone)").matches; } catch { /* ignore */ }
  const entry: AuthLogEntry = { event, time: new Date().toISOString(), window: installed ? "installed app" : "browser tab", ...(reason ? { reason } : {}) };
  try {
    const list = JSON.parse(s.getItem(AUTH_LOG_KEY) ?? "[]") as AuthLogEntry[];
    s.setItem(AUTH_LOG_KEY, JSON.stringify([...list, entry].slice(-10)));
  } catch {
    s.setItem(AUTH_LOG_KEY, JSON.stringify([entry]));
  }
}
