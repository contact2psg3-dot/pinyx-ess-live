export type EmployeeLogin = {
  user_id: string;
  employee_id: string;
  client_id: string;
  login_code: string | null;
  must_change_password: boolean;
};

export type Employee = {
  id: string;
  client_id: string;
  emp_code: string;
  name: string;
  designation: string | null;
  department: string | null;
  email: string | null;
  mobile: string | null;
  address: string | null;
  dob: string | null;
  doj: string | null;
  gender: string | null;
  father_name: string | null;
  reporting_manager: string | null;
  manager_employee_id: string | null;
  bank_name: string | null;
  bank_account: string | null;
  ifsc: string | null;
  pan: string | null;
  aadhaar: string | null;
  uan: string | null;
  esic_no: string | null;
  status: string;
  category: string | null;
  skill: string | null;
  is_approver: boolean;
  hr_checklist: Record<string, unknown> | null;
  confirmed_on: string | null;
  probation_months: number | null;
  resignation_date: string | null;
  exit_date: string | null;
  notice_days: number | null;
};

export type EssRequest = {
  id: string;
  client_id: string;
  employee_id: string;
  kind: string;
  payload: Record<string, unknown>;
  status: string;
  decision_note: string;
  created_at: string;
  decided_at: string | null;
  workflow_version?: number;
  stage?: string;
  current_approver?: string | null;
};

export type DailyAttendance = {
  id: string;
  day: string;
  status: string;
  workbook_status: string | null;
  in_time: string | null;
  out_time: string | null;
};

export type MonthlyAttendance = {
  id: string;
  pay_month: string;
  present: number;
  paid_days: number;
  weekly_off: number;
  holidays: number;
  half_days: number;
  cl: number;
  sl: number;
  el: number;
  comp_off: number;
  lop: number;
  ot_hours: number;
  source: string;
};

export type PayrollRun = {
  id: string;
  pay_month: string;
  status: string;
  workflow_stage: string;
  locked_at: string | null;
};

export type PayrollLine = {
  id: string;
  run_id: string;
  employee_id: string;
  paid_days: number;
  month_days: number;
  basic: number | null;
  da: number | null;
  hra: number | null;
  conveyance: number | null;
  medical: number | null;
  other: number | null;
  bonus: number;
  incentive: number;
  arrears: number | null;
  ot_amount: number | null;
  gross: number | null;
  pf_ee: number | null;
  esi_ee: number | null;
  pt: number | null;
  tds: number | null;
  lwf_ee: number | null;
  other_deduction: number | null;
  total_deduction: number | null;
  net_pay: number | null;
};

export type Payslip = PayrollLine & { pay_month: string; run_status: string };

export type LeaveOpening = {
  as_of: string;
  cl: number;
  sl: number;
  el: number;
  comp_off: number;
};

export type TeamMember = { employee_id: string; emp_code: string; name: string };

export type PayrollLoan = {
  id: string;
  kind: string;
  amount: number;
  emi: number;
  recovered: number;
  status: string;
};

export type TaxDocument = {
  id: string;
  fy_start: number;
  label: string;
  storage_path: string;
  created_at: string;
};
