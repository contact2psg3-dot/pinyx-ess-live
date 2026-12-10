import { createFileRoute, isRedirect, Outlet, redirect } from "@tanstack/react-router";
import { payroll } from "@/lib/payroll-client";
import { needsPasswordChange } from "@/lib/payroll-rules";
import { loginSearch } from "@/lib/ess/session-rules";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    // Signed-in is decided from the saved sign-in on this device; a slow network never signs out.
    const { data } = await payroll.auth.getSession();
    const userId = data.session?.user?.id;
    if (!userId) throw redirect({ to: "/login", search: loginSearch() });
    try {
      const login = await payroll.from("employee_logins").select("must_change_password").eq("user_id", userId).maybeSingle();
      if (login.data && needsPasswordChange(login.data)) throw redirect({ to: "/change-password" });
    } catch (cause) {
      if (isRedirect(cause)) throw cause;
      // Payroll unreachable: open the page; it shows its own retry message.
    }
  },
  component: Outlet,
});
