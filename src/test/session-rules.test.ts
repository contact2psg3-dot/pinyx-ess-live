import { beforeEach, describe, expect, it } from "vitest";
import { isDefiniteAuthError, knownCompanyId, lastCompany, loginSearch, rememberCompany, rememberCompanyCode } from "@/lib/ess/session-rules";
import { isShortCompanyCode, isFullCompanyId } from "@/lib/payroll-rules";

describe("ESS session rules", () => {
  beforeEach(() => localStorage.clear());

  it("never signs out for slow or failed network requests", () => {
    expect(isDefiniteAuthError(new Error("Payroll took too long to respond."))).toBe(false);
    expect(isDefiniteAuthError(new TypeError("Failed to fetch"))).toBe(false);
    expect(isDefiniteAuthError({ message: "Internal Server Error", status: 500 })).toBe(false);
  });

  it("signs out only for a definite sign-in answer from Payroll", () => {
    expect(isDefiniteAuthError({ name: "AuthSessionMissingError", message: "Auth session missing!" })).toBe(true);
    expect(isDefiniteAuthError({ code: "refresh_token_not_found", message: "Invalid Refresh Token: Refresh Token Not Found" })).toBe(true);
    expect(isDefiniteAuthError({ code: "user_not_found", message: "User not found" })).toBe(true);
  });

  it("never sends people to sign-in with an empty Company ID", () => {
    expect(loginSearch()).toEqual({ company: undefined });
    rememberCompany(" FP ");
    expect(lastCompany()).toBe("FP");
    expect(loginSearch()).toEqual({ company: "FP" });
  });

  it("accepts the short Company ID FP and remembers its full ID on this device", () => {
    expect(isShortCompanyCode("FP")).toBe(true);
    expect(isFullCompanyId("FP")).toBe(false);
    rememberCompanyCode("fp", "11111111-2222-4333-8444-555555555555");
    expect(knownCompanyId("FP")).toBe("11111111-2222-4333-8444-555555555555");
  });
});
