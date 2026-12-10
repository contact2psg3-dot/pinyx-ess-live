import { describe, expect, it } from "vitest";
import { checklistSummary, hasExitRecord, hrDocumentTypes, offboardingItems, pendingHrDocuments } from "@/lib/ess/lifecycle";

describe("Payroll HR lifecycle records", () => {
  it("counts only verified checklist items and excludes not-applicable items from progress", () => {
    const result = checklistSummary(["Aadhaar", "PAN", "Photo", "Bank Proof"], {
      Aadhaar: "Y",
      PAN: "N",
      Photo: "NA",
    });
    expect(result).toEqual({ pending: ["PAN", "Bank Proof"], percent: 33 });
  });

  it("offers every pending joining and onboarding item for HR document upload", () => {
    const values = Object.fromEntries(hrDocumentTypes.map((item) => [item, "Y"]));
    values["Offer Signed"] = "N";
    values["Appointment Ltr"] = "";
    values["Induction / Policy"] = "NA";
    expect(pendingHrDocuments(values)).toEqual(["Offer Signed", "Appointment Ltr"]);
  });

  it("treats a fully not-applicable checklist as complete", () => {
    expect(checklistSummary(["Handover"], { Handover: "NA" }).percent).toBe(100);
  });

  it("does not invent an exit record when HR has saved no exit information", () => {
    expect(hasExitRecord({ resignation_date: null, exit_date: null, notice_days: null, hr_checklist: {} })).toBe(false);
  });

  it("recognises live HR resignation dates and started exit clearance", () => {
    expect(hasExitRecord({ resignation_date: "2026-11-19", exit_date: null, notice_days: null, hr_checklist: null })).toBe(true);
    expect(hasExitRecord({ resignation_date: null, exit_date: null, notice_days: null, hr_checklist: { [offboardingItems[0]]: "Y" } })).toBe(true);
  });
});
