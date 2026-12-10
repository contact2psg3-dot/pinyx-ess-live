import { createFileRoute } from "@tanstack/react-router";
import { AttendanceModule } from "@/components/ess/Modules";
import { essHead } from "@/lib/ess/head";
export const Route = createFileRoute("/attendance")({
  head: () => essHead("Attendance", "Live attendance, GPS selfie capture and correction requests in Pinyx ESS."),
  component: () => <AttendanceModule />,
});
