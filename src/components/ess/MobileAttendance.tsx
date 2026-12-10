import { requireReportingManager } from "@/lib/payroll-rules";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera, MapPin } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { payroll } from "@/lib/payroll-client";
import { useEmployee, useOwnRequestHistory, formatDate, followEmployee, withLoadLimit } from "@/lib/ess/payroll-data";
import { requestStatus, workflowQueryKey } from "@/lib/ess/workflow";
import { Status, Empty } from "./Shell";
import { fieldClass } from "./RequestForm";

type Capture = {
  file: File;
  preview: string;
  key: string;
  path: string;
  latitude: number;
  longitude: number;
  accuracy: number;
  capturedAt: string;
  action: "in" | "out";
  uploaded: boolean;
};

type MobileSession = {
  id: string;
  day: string;
  clock_in: string;
  clock_out: string | null;
  request_id: string | null;
};

export function MobileAttendance() {
  const account = useEmployee();
  const requests = useOwnRequestHistory();
  const query = useQueryClient();
  const employee = account.data?.employee;
  const [consent, setConsent] = useState(false);
  const [capture, setCapture] = useState<Capture | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const sessions = followEmployee(useQuery({
    queryKey: ["payroll-mobile-attendance", employee?.id],
    enabled: Boolean(employee),
    queryFn: () => withLoadLimit((async () => {
      const result = await payroll
        .from("employee_mobile_attendance")
        .select("id,day,clock_in,clock_out,request_id")
        .eq("employee_id", employee!.id)
        .order("clock_in", { ascending: false })
        .limit(31);
      if (result.error) throw result.error;
      return (result.data ?? []) as MobileSession[];
    })()),
  }), account.error);
  const current = sessions.data?.find((session) => !session.clock_out);

  async function chooseFile(file: File) {
    if (!employee) throw new Error("Your employee profile is still loading.");
    if (!consent) throw new Error("Please consent to selfie and location collection first.");
    if (file.type !== "image/jpeg" || file.size === 0 || file.size > 2 * 1024 * 1024) throw new Error("Choose a JPEG selfie under 2 MB.");
    if (!navigator.geolocation) throw new Error("Location is unavailable in this browser.");
    const position = await new Promise<GeolocationPosition>((resolve, reject) =>
      navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 }),
    );
    const key = crypto.randomUUID();
    setCapture({
      file,
      preview: URL.createObjectURL(file),
      key,
      path: `${employee.client_id}/${employee.id}/${key}.jpg`,
      latitude: position.coords.latitude,
      longitude: position.coords.longitude,
      accuracy: position.coords.accuracy,
      capturedAt: new Date().toISOString(),
      action: current ? "out" : "in",
      uploaded: false,
    });
  }

  async function save() {
    if (!capture) return;
    setBusy(true); setError("");
    try {
      requireReportingManager(employee);
      if (!capture.uploaded) {
        const upload = await payroll.storage.from("attendance-evidence").upload(capture.path, capture.file, { contentType: "image/jpeg", upsert: false });
        if (upload.error) throw upload.error;
        capture.uploaded = true;
        setCapture({ ...capture });
      }
      const result = await payroll.rpc("submit_mobile_attendance", {
        p_key: capture.key,
        p_action: capture.action,
        p_lat: capture.latitude,
        p_lng: capture.longitude,
        p_accuracy: capture.accuracy,
        p_path: capture.path,
        p_captured_at: capture.capturedAt,
      });
      if (result.error) throw result.error;
      URL.revokeObjectURL(capture.preview);
      setCapture(null);
      toast.success(capture.action === "out" ? "Clock-out submitted" : "Clock-in submitted");
      await Promise.all([
        query.invalidateQueries({ queryKey: ["payroll-mobile-attendance", employee?.id] }),
        query.invalidateQueries({ queryKey: ["payroll-requests", employee?.id] }),
        query.invalidateQueries({ queryKey: workflowQueryKey }),
        query.invalidateQueries({ queryKey: ["payroll-attendance", employee?.id] }),
      ]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Attendance could not be saved. Retry with the same capture.");
    } finally { setBusy(false); }
  }

  async function discard() {
    if (!capture) return;
    if (capture.uploaded) await payroll.storage.from("attendance-evidence").remove([capture.path]);
    URL.revokeObjectURL(capture.preview);
    setCapture(null);
    setError("");
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Status>{current ? "Checked in" : "Ready to clock in"}</Status>
          <p className="mt-3 text-sm">{current ? `Clocked in ${new Date(current.clock_in).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" })}` : "Use a fresh selfie and precise GPS location."}</p>
          <p className="mt-2 text-xs text-muted-foreground">Completed mobile attendance sessions are submitted for approval.</p>
        </div>
        <MapPin className="size-9 text-primary/40" />
      </div>
      <label className="flex items-start gap-3 text-xs text-muted-foreground">
        <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} className="mt-1" />
        <span>I consent to sharing this selfie, punch-time coordinates and accuracy with authorized attendance reviewers. No continuous tracking or face recognition is performed.</span>
      </label>
      {!capture ? (
        <label className={`flex cursor-pointer flex-col items-center gap-3 rounded-md border border-dashed p-6 text-center ${!consent ? "opacity-60" : ""}`}>
          <Camera className="size-7 text-primary" />
          <span className="text-sm font-medium">Take a selfie & capture GPS</span>
          <span className="text-xs text-muted-foreground">JPEG up to 2 MB · Camera and location permission required</span>
          <input aria-label="Attendance selfie" type="file" accept="image/jpeg" capture="user" disabled={!consent || busy} className={fieldClass} onChange={async (event) => {
            const file = event.target.files?.[0];
            if (!file) return;
            setBusy(true); setError("");
            try { await chooseFile(file); } catch (cause) { setError(cause instanceof Error ? cause.message : "Selfie or location capture failed."); }
            finally { setBusy(false); }
          }} />
        </label>
      ) : (
        <div className="max-w-sm space-y-3">
          <img src={capture.preview} alt="Attendance selfie preview" className="aspect-[3/4] w-full rounded-md object-cover" />
          <p className="flex items-center gap-2 text-sm"><MapPin className="size-4 text-success" />Location captured · accuracy ±{Math.round(capture.accuracy)} m</p>
          <div className="flex flex-wrap gap-2">
            <Button disabled={busy} onClick={() => void save()}>{busy ? "Saving…" : `Confirm clock ${capture.action}`}</Button>
            <Button variant="outline" disabled={busy} onClick={() => void discard()}>Retake</Button>
          </div>
        </div>
      )}
      {(error || sessions.error) && <p role="alert" className="text-sm text-destructive">{error || sessions.error?.message}</p>}
      <div className="divide-y border-t pt-2">
        {sessions.isPending && <p role="status" className="py-4 text-sm text-muted-foreground">Loading mobile attendance…</p>}
        {sessions.error && <p role="alert" className="py-4 text-sm text-destructive">{sessions.error.message}</p>}
        {!sessions.isPending && !sessions.error && !sessions.data?.length && <Empty>No mobile attendance sessions yet.</Empty>}
        {sessions.data?.map((session) => {
          const request = session.request_id ? requests.data?.find((row) => row.id === session.request_id) : undefined;
          const status = !session.clock_out ? "Clocked in" : request ? requestStatus(request) : session.request_id ? (requests.isPending ? "Checking request status…" : "Request status unavailable") : "Submitted";
          return <div key={session.id} className="flex flex-wrap items-center justify-between gap-2 py-3"><div><p className="text-sm font-medium">{formatDate(session.day)} · {new Date(session.clock_in).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" })} – {session.clock_out ? new Date(session.clock_out).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" }) : "—"}</p><p className="text-xs text-muted-foreground">{status}</p></div></div>;
        })}
      </div>
    </div>
  );
}
