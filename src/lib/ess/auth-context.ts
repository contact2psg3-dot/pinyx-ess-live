import { createContext, useContext } from "react";
import type { User } from "@supabase/supabase-js";
import type { EmployeeLogin } from "@/lib/payroll-types";

export const EssAuthContext = createContext<{
  user: User | null;
  employeeLogin: EmployeeLogin | null;
  loading: boolean;
  /** Set when the employee is signed in but Payroll could not be reached to confirm access. */
  loginError: string | null;
  retry: () => void;
  refreshEmployeeLogin: () => Promise<EmployeeLogin | null>;
}>({ user: null, employeeLogin: null, loading: true, loginError: null, retry: () => undefined, refreshEmployeeLogin: async () => null });

export const useEssAuth = () => useContext(EssAuthContext);
