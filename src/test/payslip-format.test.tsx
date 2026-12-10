import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { StandardPayslip } from "@/lib/ess/payslip/StandardPayslip";
import { rupeesInWords } from "@/lib/ess/payslip/amount-words";
import { loadSlipCompany } from "@/lib/ess/payslip/print";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/lib/payroll-client", () => ({ payroll: { rpc } }));

describe("ESS payslip company details", () => {
  it("reads only name, address, and GSTIN from the employee-scoped Payroll function", async () => {
    rpc.mockResolvedValueOnce({ data: { name: "FP Company", address: "12 Example Road", gstin: "09ABCDE1234F1Z5", logo_url: "ignored" }, error: null });
    await expect(loadSlipCompany("Fallback Company")).resolves.toEqual({ name: "FP Company", address: "12 Example Road", gstin: "09ABCDE1234F1Z5" });
    expect(rpc).toHaveBeenLastCalledWith("ess_payslip_company");
  });

  it("keeps the name when Payroll returns an error", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { message: "Unavailable" } });
    await expect(loadSlipCompany("FP Company")).resolves.toEqual({ name: "FP Company" });
  });

  it("keeps the name when the request fails", async () => {
    rpc.mockRejectedValueOnce(new Error("Network unavailable"));
    await expect(loadSlipCompany("FP Company")).resolves.toEqual({ name: "FP Company" });
  });
});

describe("ESS payslip uses Payroll's standard slip", () => {
  it("prints the same sections and figures as Payroll", () => {
    const line = { employee_id: "e1", pay_month: "2026-10-01", month_days: 31, paid_days: 30, basic: 15000, da: 0, hra: 5000, gross: 20000, pf_ee: 1800, esi_ee: 0, pt: 200, tds: 0, total_deduction: 2000, net_pay: 18000, snapshot: {} };
    const html = renderToStaticMarkup(<StandardPayslip line={line} emp={{ emp_code: "FP004", name: "Test Employee" }} client={{ name: "FP Company" }} month={line.pay_month} />);
    expect(html).toContain("PAY SLIP FOR THE MONTH OF OCTOBER 2026");
    expect(html).toContain("FP004");
    expect(html).toContain("18,000.00");
    expect(html).toContain("NET PAY : Eighteen Thousand Only");
  });
  it("writes amounts in Indian words like Payroll", () => {
    expect(rupeesInWords(125000)).toBe("One Lakh Twenty Five Thousand Only");
  });
});
