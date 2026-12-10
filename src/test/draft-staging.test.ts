import { describe, expect, it } from "vitest";
import { livePayroll, resolveDraftStaging, resolvePayrollEnvironment } from "@/lib/ess/payroll-environment";
import { isDraftStagingHost, stagingCorsHeaders, errorStatus, validateEssMethod } from "@/lib/ess/staging-api";

const draftDb = "https://a8e3da9c-6670-4b9d-8a38-dcddd0d7ad08-thr_cf5jsrtbh7e3.lovableproject.com/_port_8001";
const preview = "id-preview-1--a8e3da9c-6670-4b9d-8a38-dcddd0d7ad08.lovable.app";

describe("Draft Payroll staging", () => {
  it("uses the migrated main Payroll for production employee connections", () => {
    expect(resolvePayrollEnvironment("pinyxess.online")).toEqual({
      mode: "live",
      url: "https://fhcwlvpjrdyauafabwre.supabase.co",
      key: "sb_publishable_jwgyEnuS_3Eb6WDRyF3CTg_fZnb-dkd",
      apiOrigin: "https://pinyxpayroll.online",
      storageKey: "pinyx-ess-auth:fhcwlvpjrdyauafabwre",
    });
  });
  it("keeps production ESS hosts on live legacy Payroll even with the draft flag", () => {
    expect(resolveDraftStaging("pinyxess.online", "https://pinyxess.online", draftDb, "draft-key").mode).toBe("live");
    expect(resolveDraftStaging("pinyx-employee-hub.lovable.app", "https://pinyx-employee-hub.lovable.app", draftDb, "draft-key").mode).toBe("live");
    expect(resolveDraftStaging("id-preview--a8e3da9c-6670-4b9d-8a38-dcddd0d7ad08.lovable.app", "https://x", draftDb, "draft-key").mode).toBe("live");
  });
  it("uses this draft's backend, same-origin API and separate sign-in storage", () => {
    expect(resolveDraftStaging(preview, `https://${preview}`, draftDb, "draft-key")).toEqual({ mode: "staging", url: draftDb, key: "draft-key", apiOrigin: `https://${preview}`, storageKey: "pinyx-ess-draft-staging-auth:a8e3da9c-6670-4b9d-8a38-dcddd0d7ad08-thr_cf5jsrtbh7e3.lovableproject.com" });
  });
  it("blocks rather than falls back when the backend is live Payroll, production ESS or incomplete", () => {
    expect(resolveDraftStaging(preview, "https://p", livePayroll.url, "draft-key").mode).toBe("unconfigured");
    expect(resolveDraftStaging(preview, "https://p", "https://c--733e8218-ede0-4014-ae28-265711a267d9-prod.lovable.cloud", "draft-key").mode).toBe("unconfigured");
    expect(resolveDraftStaging(preview, "https://p", draftDb, livePayroll.key).mode).toBe("unconfigured");
    expect(resolveDraftStaging(preview, "https://p", draftDb, undefined).mode).toBe("unconfigured");
  });
  it("serves the staging API only on draft hosts and grants CORS only to draft origins", () => {
    expect(isDraftStagingHost("pinyxess.online")).toBe(false);
    expect(isDraftStagingHost("pinyxpayroll.online")).toBe(false);
    expect(isDraftStagingHost(preview)).toBe(true);
    expect(stagingCorsHeaders("https://pinyxess.online")["Access-Control-Allow-Origin"]).toBeUndefined();
    expect(stagingCorsHeaders("https://evil.example")["Access-Control-Allow-Origin"]).toBeUndefined();
    expect(stagingCorsHeaders(`https://${preview}`)["Access-Control-Allow-Origin"]).toBe(`https://${preview}`);
  });
  it("maps Payroll's confirmed errors to the contract status codes", () => {
    expect(errorStatus("Request not found")).toBe(404);
    expect(errorStatus("No request approval access")).toBe(403);
    expect(errorStatus("Request changed; refresh and try again")).toBe(409);
    expect(errorStatus("Forward this claim for final approval")).toBe(400);
    expect(() => validateEssMethod({ method: "decision", request_id: "5a6e0000-0000-4000-8000-000000000001", revision: 0, action: "reject", note: " " })).toThrow("Rejection reason required");
  });
});
