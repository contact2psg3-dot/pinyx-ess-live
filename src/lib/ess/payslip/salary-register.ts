// Copied from Pinyx Payroll so ESS slips match Payroll exactly. Keep in sync with Payroll; display only, no calculations of pay.
export const isStaffVSkill = (skill?: string | null) => ["staff_m", "staff_v"].includes((skill ?? "").trim().toLowerCase());
export type BreakupMode = "pct_gross" | "pct_basic" | "fixed";
export type BreakupHead = { mode: BreakupMode; value: number };
/** Staff_v manual breakup: each head is % of gross, % of Basic, or a fixed amount; the balance goes to Other. */
export type ManualBreakup = Partial<Record<"basic" | "da" | "hra" | "conveyance" | "medical" | "bonus" | "site_allowance" | "special_allowance", BreakupHead>> & { other_label?: string };
export function manualBreakup(gross: number, spec?: ManualBreakup | null) {
  const g = Math.max(0, Number(gross) || 0);
  let rem = g;
  const head = (h: BreakupHead | undefined, basic: number) => {
    if (!h || !(Number(h.value) > 0)) return 0;
    const amt = h.mode === "fixed" ? Number(h.value) : h.mode === "pct_basic" ? basic * Number(h.value) / 100 : g * Number(h.value) / 100;
    const v = Math.min(rem, Math.max(0, Math.round(amt))); rem -= v; return v;
  };
  const basic = head(spec?.basic, 0);
  const da = head(spec?.da, basic);
  const hra = head(spec?.hra, basic);
  const conveyance = head(spec?.conveyance, basic);
  const medical = head(spec?.medical, basic);
  const bonus = head(spec?.bonus, basic);
  const site_allowance = head(spec?.site_allowance, basic);
  const special_allowance = head(spec?.special_allowance, basic);
  return { basic, da, hra, conveyance, medical, bonus, site_allowance, special_allowance, other: rem };
}
export function maskAccount(account: string | null | undefined): string {
  const digits = String(account ?? "").trim();
  if (!digits) return "—";
  return digits.length <= 4 ? "••••" : `••••${digits.slice(-4)}`;
}

export type RegisterLine = { employee_id: string; snapshot?: unknown; [key: string]: unknown };
type Employee = { emp_code?: string; name?: string; bank_account?: string | null; ifsc?: string | null };
const record = (value: unknown): Record<string, unknown> => value && typeof value === 'object' ? value as Record<string, unknown> : {};
const number = (value: unknown): number | null => value == null || value === '' || !Number.isFinite(Number(value)) ? null : Number(value);
const heads = [['Basic', 'basic'], ['DA / VDA', 'da'], ['HRA', 'hra'], ['Conveyance', 'conveyance'], ['Medical', 'medical'], ['Site Allowance', 'site_allowance'], ['Special Allowance', 'special_allowance'], ['Other Allowance', 'other'], ['Bonus', 'bonus']] as const;
export const salaryGroups: { id: string; label: string; columns: { label: string; key: string }[] }[] = [
  { id: 'actual', label: 'Actual Salary', columns: [...heads.map(([label, key]) => ({ label, key: `actual_${key}` })), { label: 'Actual Gross', key: 'actual_gross' }] },
  { id: 'earned', label: 'Earned Salary', columns: [...heads.map(([label, key]) => ({ label: label ?? '', key: key ?? '' })), { label: 'OT Hours', key: 'ot_hours' }, { label: 'OT Amount', key: 'ot_amount' }, { label: 'Arrears', key: 'arrears' }, { label: 'Incentive', key: 'incentive' }, { label: 'Earned Gross', key: 'gross' }] },
  { id: 'deductions', label: 'Deductions', columns: [['PF (EE)', 'pf_ee'], ['ESI (EE)', 'esi_ee'], ['PT', 'pt'], ['LWF (EE)', 'lwf_ee'], ['TDS', 'tds'], ['Other Deductions', 'other_deduction'], ['Total Deductions', 'total_deduction']].map(([label, key]) => ({ label: label ?? '', key: key ?? '' })) },
  { id: 'net', label: 'Net Paid', columns: [{ label: 'Net Paid', key: 'net_pay' }] },
  { id: 'employer', label: 'Employer Contributions & CTC', columns: [['EPF (ER)', 'epf_er'], ['EPS', 'eps'], ['ESI (ER)', 'esi_er'], ['EDLI', 'edli'], ['PF Admin', 'pf_admin'], ['LWF (ER)', 'lwf_er'], ['CTC', 'ctc']].map(([label, key]) => ({ label: label ?? '', key: key ?? '' })) },
  { id: 'bank', label: 'Bank Details', columns: [{ label: 'Bank Account', key: 'bank_account' }, { label: 'IFSC', key: 'ifsc' }] },
];
export const salaryIdentity = ['Code', 'Name', 'State', 'Paid Days'];
export function salaryRegisterRow(line: RegisterLine, current?: Employee, revealBank = false) {
  const snap = record(line['snapshot']), saved = record(snap['emp']);
  const gross = number(saved['monthly_gross']);
  // Only the original saved manual structure is a trustworthy fixed-head basis.
  const fixed = gross !== null && isStaffVSkill(String(saved['skill'] ?? '')) && saved['salary_breakup']
    ? manualBreakup(gross, saved['salary_breakup'] as ManualBreakup) : null;
  const values: Record<string, string | number | null> = {};
  for (const group of salaryGroups) for (const column of group.columns) values[column.key] = number(line[column.key]);
  for (const [, key] of heads) values[`actual_${key}`] = fixed?.[key] ?? null;
  values['actual_gross'] = gross;
  values['site_allowance'] = number(snap['site_allowance']) ?? number(line['site_allowance']) ?? 0;
  values['special_allowance'] = number(snap['special_allowance']) ?? number(line['special_allowance']) ?? 0;
  const bank = typeof saved['bank_account'] === 'string' ? saved['bank_account'] : current?.bank_account;
  values['bank_account'] = revealBank ? bank ?? '' : maskAccount(bank);
  values['ifsc'] = typeof saved['ifsc'] === 'string' ? saved['ifsc'] : current?.ifsc ?? '';
  return { code: String(saved['emp_code'] ?? current?.emp_code ?? ''), name: String(saved['name'] ?? current?.name ?? ''), values, identity: [String(saved['emp_code'] ?? current?.emp_code ?? ''), String(saved['name'] ?? current?.name ?? ''), String(line['state'] ?? ''), number(line['paid_days'])] };
}
