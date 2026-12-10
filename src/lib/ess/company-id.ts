import { payroll } from "@/lib/payroll-client";
import { companyIdFromInput, isFullCompanyId, isShortCompanyCode } from "@/lib/payroll-rules";
import { knownCompanyId, rememberCompanyCode } from "./session-rules";

export const SHORT_CODE_UNAVAILABLE =
  "Short Company IDs like FP need a one-time switch in Payroll. Until then, paste the company login link from Payroll or the full Company ID.";

/**
 * Turns what the employee typed (short code like "FP", full ID, or a pasted link) into
 * Payroll's full company ID. Short codes use this device's memory first, then Payroll's
 * public `resolve_company_code` lookup when Payroll provides it.
 */
export async function resolveCompanyId(input: string): Promise<string> {
  const value = companyIdFromInput(input);
  if (isFullCompanyId(value)) return value.toLowerCase();
  if (!isShortCompanyCode(value)) throw new Error("Enter the Company ID issued by Payroll, for example FP.");
  const known = knownCompanyId(value);
  if (known) return known;
  const result = await payroll.rpc("resolve_company_code" as never, { p_code: value } as never);
  if (result.error) {
    if ((result.error as { code?: string }).code === "PGRST202") throw new Error(SHORT_CODE_UNAVAILABLE);
    throw new Error("Payroll could not be reached. Check your internet connection and try again.");
  }
  const id = typeof result.data === "string" ? result.data : null;
  if (!id || !isFullCompanyId(id)) throw new Error("Company ID not found.");
  return id.toLowerCase();
}

/** After a successful sign-in, remember this company's short code on the device. */
export async function rememberShortCode(typed: string, companyId: string): Promise<string | null> {
  const value = companyIdFromInput(typed);
  if (isShortCompanyCode(value) && !isFullCompanyId(value)) {
    rememberCompanyCode(value, companyId);
    return value.toUpperCase();
  }
  try {
    const row = await payroll.from("clients").select("code").eq("id", companyId).maybeSingle();
    const code = (row.data as { code?: string | null } | null)?.code?.trim();
    if (code && isShortCompanyCode(code)) {
      rememberCompanyCode(code, companyId);
      return code.toUpperCase();
    }
  } catch { /* optional */ }
  return null;
}
