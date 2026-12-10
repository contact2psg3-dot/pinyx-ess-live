import type { Employee } from "@/lib/payroll-types";

export type CheckState = "Y" | "N" | "NA";

export const joiningDocuments = [
  "Aadhaar", "PAN Card", "Bank Proof", "Photo", "Education Cert.", "Experience / Relieving (prev.)",
  "PF Form 11 (Declaration)", "ESIC Declaration (Form 1)", "EPF Nomination (Form 2)",
  "Gratuity Nomination (Form F)", "Appointment Letter Signed", "Background Verification",
] as const;

export const onboardingItems = [
  "Offer Signed", "Joining Kit / Form", "Aadhaar", "PAN", "Bank Proof", "Photo", "Edu / Exp Docs",
  "Form 11", "UAN Linked", "ESIC IP", "Nomination (F2/F)", "Appointment Ltr", "Induction / Policy",
] as const;

export const hrDocumentTypes: readonly string[] = [...new Set([...joiningDocuments, ...onboardingItems])];

export function pendingHrDocuments(values: Record<string, unknown>) {
  return checklistSummary(hrDocumentTypes, values).pending;
}

export const offboardingItems = [
  "Resignation Accepted", "Handover", "Asset / NOC", "F&F Done", "PF/ESIC Exit", "Relieving / Exp Ltr", "Exit Interview",
] as const;

/** Matches Payroll's HR tracker: only Y is verified and NA is outside the progress denominator. */
export function checklistSummary(items: readonly string[], values: Record<string, unknown>) {
  const applicable = items.filter((item) => values[item] !== "NA");
  const pending = applicable.filter((item) => values[item] !== "Y");
  return {
    pending,
    percent: applicable.length ? Math.round(((applicable.length - pending.length) / applicable.length) * 100) : 100,
  };
}

export function hasExitRecord(employee: Pick<Employee, "resignation_date" | "exit_date" | "notice_days" | "hr_checklist">) {
  if (employee.resignation_date || employee.exit_date || employee.notice_days != null) return true;
  const checklist = employee.hr_checklist ?? {};
  return offboardingItems.some((item) => checklist[item] === "Y" || checklist[item] === "NA");
}
