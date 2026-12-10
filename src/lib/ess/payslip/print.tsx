import { payroll } from "@/lib/payroll-client";
import { StandardPayslip } from "./StandardPayslip";
import { SLIP_CSS } from "./slip-css";

type SlipCompany = { name: string | null; address?: string | null; gstin?: string | null };

/** Same zero page margin as Payroll: no browser headers/footers on the slip. */
const PAGE_CSS = "@page { size: A4 portrait; margin: 0; } body { margin: 0; }";

/** Payroll resolves the company from the employee session; no company ID is sent. */
export async function loadSlipCompany(fallbackName?: string | null): Promise<SlipCompany> {
  const fallback = { name: fallbackName ?? null };
  try {
    const { data, error } = await payroll.rpc("ess_payslip_company");
    if (error || !data) return fallback;
    const company = data as Partial<SlipCompany>;
    return { name: company.name || fallback.name, address: company.address ?? null, gstin: company.gstin ?? null };
  } catch {
    return fallback;
  }
}

/** Opens Payroll's standard salary slip in its own window and prints it (choose "Save as PDF"). Call directly from a click. */
export async function printPayslip(line: Record<string, unknown> & { pay_month: string }, emp: unknown, fallbackName?: string | null) {
  const target = window.open("", "_blank");
  if (!target) throw new Error("Allow pop-ups to open the salary slip.");
  target.document.title = "Salary slip";
  target.document.body.textContent = "Preparing salary slip…";
  try {
    const client = await loadSlipCompany(fallbackName);
    const { renderToStaticMarkup } = await import("react-dom/server");
    const se = { ...((emp as object) ?? {}), ...(((line["snapshot"] as { emp?: object } | null)?.emp) ?? {}) } as { emp_code?: string; name?: string };
    const title = `Salary Slip ${line.pay_month.slice(0, 7)} ${se.emp_code ?? ""} ${se.name ?? ""}`.trim();
    const doc = target.document;
    doc.head.innerHTML = "";
    const meta = doc.createElement("meta"); meta.setAttribute("charset", "utf-8"); doc.head.appendChild(meta);
    const t = doc.createElement("title"); t.textContent = title; doc.head.appendChild(t);
    const style = doc.createElement("style"); style.textContent = `${SLIP_CSS}\n${PAGE_CSS}\n*{box-sizing:border-box;margin:0;padding:0}`; doc.head.appendChild(style);
    doc.body.className = "salary-slip-print";
    doc.body.innerHTML = renderToStaticMarkup(
      <div className="salary-slip-batch"><article className="salary-slip-sheet"><StandardPayslip line={line} emp={emp} client={client} month={line.pay_month} revealBank={false} /></article></div>,
    );
    await Promise.all(Array.from(doc.images, (image) => new Promise<void>((resolve) => {
      const done = (ok: boolean) => { if (!ok) image.remove(); resolve(); };
      const timer = window.setTimeout(() => done(false), 15000);
      if (image.complete) { window.clearTimeout(timer); done(image.naturalWidth > 0); }
      else { image.onload = () => { window.clearTimeout(timer); done(image.naturalWidth > 0); }; image.onerror = () => { window.clearTimeout(timer); done(false); }; }
    })));
    if (target.closed) return;
    doc.close();
    target.focus();
    target.print();
  } catch (error) {
    target.close();
    throw error;
  }
}
