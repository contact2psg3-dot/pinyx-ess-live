import { salaryRegisterRow } from "./salary-register";
import { rupeesInWords } from "./amount-words";

/* eslint-disable @typescript-eslint/no-explicit-any */
const amt = (v: unknown) => { const n = Number(v); return v == null || v === "" || !Number.isFinite(n) || n === 0 ? "-" : n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
const days = (v: unknown) => v == null || v === "" ? "" : Number(v).toFixed(1);
const dmy = (s?: string | null) => { if (!s) return ""; const d = new Date(s.slice(0, 10) + "T00:00:00"); return isNaN(+d) ? s : `${String(d.getDate()).padStart(2, "0")}-${d.toLocaleString("en-US", { month: "short" })}-${d.getFullYear()}`; };

export type SlipBalances = { el?: number | null; sl?: number | null; cl?: number | null };

/** The standard Pinyx salary slip layout used for every Account (HR view and ESS). */
export function StandardPayslip({ line, emp, client, month, balances, revealBank = true }: { line: any; emp: any; client?: { name?: string | null; address?: string | null; gstin?: string | null; logo_url?: string | null } | null; month: string; balances?: SlipBalances; revealBank?: boolean }) {
  const snap = (line.snapshot ?? {}) as any; const se = { ...(emp ?? {}), ...(snap.emp ?? {}) };
  void revealBank; // Salary slips show the full saved bank account, matching the employer's reference format.
  const row = salaryRegisterRow(line, emp, true); const v = row.values as any;
  const a = (snap.attendance ?? {}) as any;
  const lwp = a.lop ?? a.lop_days ?? a.lwp ?? (Number(line.month_days) - Number(line.paid_days) > 0 ? Number(line.month_days) - Number(line.paid_days) : 0);
  const absent = a.absent_days ?? a.absent ?? 0;
  const title = new Date(`${month.slice(0, 7)}-01T00:00:00`).toLocaleDateString("en-US", { month: "long", year: "numeric" }).toUpperCase();
  const info: [string, unknown, string, unknown, string, unknown][] = [
    ["Employee Code", se.emp_code, "Unit", snap.unit?.name ?? se.unit_name ?? line.state, "Bank Name", se.bank_name],
    ["Name", se.name, "PAN", se.pan, "Account", v.bank_account],
    ["Designation", se.designation, "Aadhar", se.aadhaar ?? se.aadhar, "IFSC", v.ifsc],
    ["Department", se.department, "UAN", se.uan, "PF A/C", se.pf_no ?? se.pf_account],
    ["Date of Joining", dmy(se.doj), "ESIC", se.esic_no, "EL Balance", days(balances?.el)],
    ["Month Days", days(line.month_days), "Absent Days", days(absent), "SL Balance", days(balances?.sl)],
    ["Paid Days", days(line.paid_days), "LWP Days", days(lwp), "CL Balance", days(balances?.cl)],
  ];
  const fixedAllow = Number(v.actual_other ?? 0) + Number(v.actual_site_allowance ?? 0) + Number(v.actual_special_allowance ?? 0) + Number(v.actual_bonus ?? 0);
  const earnedAllow = Number(line.other ?? 0) + Number(v.site_allowance ?? 0) + Number(v.special_allowance ?? 0) + Number(line.bonus ?? 0);
  const earn: [string, unknown, unknown][] = [
    ["Basic", v.actual_basic, line.basic], ["Dearness Allowance", v.actual_da, line.da], ["HRA", v.actual_hra, line.hra],
    ["Travel / Conveyance", v.actual_conveyance, line.conveyance], ["Medical Allowance", v.actual_medical, line.medical],
    ["Other Allowance", fixedAllow, earnedAllow], ["Overtime", null, line.ot_amount], ["Arrears + Incentive", null, Number(line.arrears ?? 0) + Number(line.incentive ?? 0)],
  ];
  const invoice = snap.contract_calculation?.invoice;
  if (se.category === 'Consultant') {
    earn.splice(0, earn.length, ['Consultant Fee', null, invoice?.fee ?? line.basic], ['GST', null, invoice?.gst], ['Reimbursement', null, invoice?.reimbursement], ['', null, null], ['', null, null], ['', null, null], ['', null, null], ['', null, null]);
  }
  const grossEarnings = invoice?.invoiceTotal ?? line.gross;
  const ded: [string, unknown][] = [["Provident Fund", line.pf_ee], ["ESIC", line.esi_ee], ["Professional Tax", line.pt], ["Labour Welfare Fund", line.lwf_ee], ["TDS (Income Tax)", line.tds], ["Advance / Loan", Number(snap.loan_emi ?? 0) || null], ["Other Deduction", line.other_deduction]];
  const loanAmt = Number(snap.loan_emi ?? 0); if (loanAmt) ded[6] = ["Other Deduction", Math.max(0, Number(line.other_deduction ?? 0) - loanAmt)];
  return (
    <div className="payslip-std">
      <header>{client?.logo_url && <img className="payslip-account-logo" src={client.logo_url} alt={`${client.name ?? 'Account'} logo`} />}<div className="payslip-company-heading"><h2>{client?.name ?? ""}</h2>{(client?.address || client?.gstin) && <p>{[client?.address, client?.gstin ? `GSTIN: ${client.gstin}` : ''].filter(Boolean).join(' ')}</p>}<h3>PAY SLIP FOR THE MONTH OF {title}</h3></div></header>
      <table className="payslip-std-info"><colgroup><col className="slip-col-label" /><col className="slip-col-fixed" /><col className="slip-col-earned" /><col className="slip-col-deduction" /><col className="slip-col-bank-label" /><col className="slip-col-bank-value" /></colgroup>
        <tbody>{info.map(r => <tr key={r[0]}><th>{r[0]}</th><td>{String(r[1] ?? "")}</td><th>{r[2]}</th><td>{String(r[3] ?? "")}</td><th>{r[4]}</th><td>{String(r[5] ?? "")}</td></tr>)}</tbody></table>
      <table className="payslip-std-pay"><colgroup><col className="slip-col-label" /><col className="slip-col-fixed" /><col className="slip-col-earned" /><col className="slip-col-deduction" /><col className="slip-col-amount" /></colgroup>
        <thead><tr><th>EARNINGS</th><th>FIXED</th><th>EARNED</th><th>DEDUCTIONS</th><th>AMOUNT</th></tr></thead>
        <tbody>{earn.map((e, i) => <tr key={i}><td>{e[0]}</td><td className="n">{i >= 6 ? "" : amt(e[1])}</td><td className="n">{amt(e[2])}</td><td>{ded[i]?.[0] ?? ""}</td><td className="n">{ded[i] ? amt(ded[i][1]) : ""}</td></tr>)}
          <tr className="tot"><td>GROSS EARNINGS</td><td className="n">{se.category === 'Consultant' ? '' : amt(v.actual_gross)}</td><td className="n">{amt(grossEarnings)}</td><td>TOTAL DEDUCTIONS</td><td className="n">{amt(line.total_deduction)}</td></tr>
          <tr className="net"><td colSpan={4} className="n">NET PAY (Rs)</td><td className="c">{amt(line.net_pay)}</td></tr></tbody></table>
      <p className="words">NET PAY : {rupeesInWords(line.net_pay)}</p>
      <p className="note">This is a computer generated pay slip and does not require signature.</p>
    </div>
  );
}
