/** Safe even when import.meta.env is missing (e.g. some non-Vite hosts). */
const env: Record<string, string | undefined> = (typeof import.meta !== "undefined" && (import.meta as { env?: Record<string, string | undefined> }).env) || {};
const MAIN_PAYROLL_URL = "https://fhcwlvpjrdyauafabwre.supabase.co";
const MAIN_PAYROLL_KEY = "sb_publishable_jwgyEnuS_3Eb6WDRyF3CTg_fZnb-dkd";
/** Production ESS's own backend: never usable as Payroll. */
const PRODUCTION_ESS_BACKEND = /(^|\.)c--733e8218-ede0-4014-ae28-265711a267d9-prod\.lovable\.cloud$|svviubotairrerzlwfcj/;

/** Env values win, unless they point at this app's own backend (auto-set), which holds no Payroll data. */
export function mainPayrollTarget(envUrl?: string, envKey?: string) {
  let envHost = "";
  try { envHost = new URL(envUrl ?? "").hostname; } catch { envHost = ""; }
  const usable = !!envHost && !!envKey && !PRODUCTION_ESS_BACKEND.test(envHost) && !envKey.startsWith("sb_secret_");
  const url = (usable && envUrl ? envUrl : MAIN_PAYROLL_URL).replace(/\/+$/, "");
  const key = usable && envKey ? envKey : MAIN_PAYROLL_KEY;
  let host = "payroll";
  try { host = new URL(url).hostname.split(".")[0] ?? host; } catch { /* keep default */ }
  return { url, key, storageKey: `pinyx-ess-auth:${host}` };
}

export const livePayroll = {
  ...mainPayrollTarget(env["VITE_SUPABASE_URL"], env["VITE_SUPABASE_PUBLISHABLE_KEY"]),
  apiOrigin: "https://pinyxpayroll.online",
};

function httpsOrigin(value: string | undefined) {
  try {
    const url = new URL(value ?? "");
    return url.protocol === "https:" && !url.username && !url.password && url.pathname === "/" && !url.search && !url.hash ? url : null;
  } catch { return null; }
}

const DRAFT_HOST = /^id-preview-\d+--a8e3da9c-6670-4b9d-8a38-dcddd0d7ad08\.lovable\.app$|^a8e3da9c-6670-4b9d-8a38-dcddd0d7ad08-thr_[a-z0-9]+\.lovableproject\.com$/;

/**
 * Draft staging: this draft's own isolated backend (served at /_port_8001) plus the same-origin staging API.
 * Only on localhost or this project's draft preview hosts; anything else falls back to live legacy mode.
 */
export function resolveDraftStaging(host: string, origin: string, url?: string, key?: string) {
  if (!(host === "localhost" || DRAFT_HOST.test(host))) return { mode: "live", ...livePayroll } as const;
  let database: URL | null = null;
  try { database = new URL(url ?? ""); } catch { database = null; }
  if (!database || database.protocol !== "https:" || database.pathname !== "/_port_8001" || database.search || database.hash || database.username ||
      !DRAFT_HOST.test(database.hostname) || PRODUCTION_ESS_BACKEND.test(database.hostname) || !key || key === livePayroll.key || key.startsWith("sb_secret_")) {
    return { mode: "unconfigured" } as const;
  }
  return { mode: "staging", url: `${database.origin}/_port_8001`, key, apiOrigin: origin, storageKey: `pinyx-ess-draft-staging-auth:${database.hostname}` } as const;
}

export function resolvePayrollEnvironment(host: string, flag?: string, url?: string, key?: string, apiOrigin?: string) {
  if (flag !== "true" || !(host === "localhost" || /^id-preview--[a-f0-9-]+\.lovable\.app$/.test(host))) {
    return { mode: "live", ...livePayroll } as const;
  }
  const database = httpsOrigin(url);
  const api = httpsOrigin(apiOrigin);
  if (!database || !/^([a-z0-9]+\.supabase\.co|c--[a-f0-9-]+-prod\.lovable\.cloud)$/.test(database.hostname) || database.port || database.origin === livePayroll.url ||
      !key?.startsWith("sb_publishable_") || key === livePayroll.key || !api || api.port || api.origin === database.origin ||
      /(^|\.)pinyxpayroll\.online$|^pinyx-payroll\.lovable\.app$|54b19e10-?dad5-?4d57-?9abf-?fd46b452a347/.test(api.hostname)) {
    return { mode: "unconfigured" } as const;
  }
  return { mode: "staging", url: database.origin, key, apiOrigin: api.origin, storageKey: `pinyx-ess-staging-auth:${database.hostname}` } as const;
}

export function payrollEnvironment() {
  if (env["VITE_ESS_WORKFLOW_STAGING"] === "draft") {
    return resolveDraftStaging(typeof window === "undefined" ? "" : window.location.hostname, typeof window === "undefined" ? "" : window.location.origin,
      env["VITE_SUPABASE_URL"], env["VITE_SUPABASE_PUBLISHABLE_KEY"]);
  }
  return resolvePayrollEnvironment(typeof window === "undefined" ? "" : window.location.hostname,
    env["VITE_ESS_WORKFLOW_STAGING"], env["VITE_ESS_STAGING_DATA_URL"],
    env["VITE_ESS_STAGING_PUBLISHABLE_KEY"], env["VITE_ESS_STAGING_API_ORIGIN"]);
}