<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## ESS architecture
- Keep root vercel.json limited to deployment headers, with no-cache/no-store/must-revalidate for every path; this supports optional Vercel hosting without overriding TanStack routing or Lovable's deployment target.
- Use src/lib/payroll-client.ts for all employee authentication, records, storage and RPCs; the external Payroll backend is authoritative and no separate employee database is used.
- Scope production Payroll auth storage to its backend identity so a backend migration cannot reuse another project's saved tokens.
- Employee sign-in derives Payroll's synthetic address from Company ID and Employee Code, then requires an employee_logins row before opening the workspace.
- Keep Payroll reads employee-scoped through the live session. Never directly update payroll, salary or attendance tables; employee changes use ess_requests and mobile attendance uses submit_mobile_attendance.
- Do not add demo or sample records. Unsupported modules stay visible as Coming soon, while loading, empty and error states reflect the live queries.
- Shared responsive navigation is Shell; all content destinations have leaf route metadata and existing URLs stay functional.
- Installable app is manifest-only; public/sw.js is a kill-switch that evicts the old offline worker and its caches, and nothing registers a service worker, because stale installed-app caches caused blank screens.
- public/.well-known/assetlinks.json declares the Android TWA package and signing fingerprint so the wrapper opens without a browser URL bar; keep both values in sync with the Play-signed build, because a mismatch leaves the bar visible.
- /repair (Clear-Site-Data) and /diagnose are static server pages with no app code so they work even when the app bundle fails; diagnostics never show tokens or employee data.
- Payslips use Payroll's StandardPayslip, helpers and slip CSS in a dedicated print window; use the employee-scoped `ess_payslip_company` RPC for header details and fall back to the known company name, without broadening access or computing pay in ESS.
- Sign out only on a definite auth answer, a missing employee_logins row, or the Sign out button; slow or failed Payroll checks keep the session and show a retry, because the saved sign-in is shared by every ESS window.
- Short Company IDs resolve through device memory, then Payroll's public resolve_company_code RPC when it exists; ESS never creates Payroll functions.
- The forced password change is decided only by employee_logins.must_change_password; ESS completes it through Payroll's /api/public/ess/complete-password endpoint, because only Payroll may clear that flag.
- Map new employee actions to Payroll's existing request kinds and payloads; use the shared workspace catalogue to distinguish live modules from screens without a Payroll workflow.
- Build manager leave summaries from assigned, approved Payroll requests only; missing team attendance access must not be interpreted as zero attendance.
- Production still uses Payroll’s legacy reimbursement kind for travel and assigned manager decisions; do not label a legacy approval as a forward because it does not record a recipient.
- Draft staging (VITE_ESS_WORKFLOW_STAGING=draft in git-ignored .env.local) uses only this draft's /_port_8001 backend and the same-origin /api/public/ess/requests copy of Payroll's contract, which answers 503 off draft hosts, so accepting it cannot reroute production.
- Payroll's versioned approval workflow (incl. private document uploads) runs against live Payroll in production and against isolated data only in staging; incomplete staging config blocks connections, because it passed end-to-end staging verification and live records must never mix with test data.
- ESS caps every employee document upload at 5 MB (PDF/JPEG/PNG/DOCX), the user's chosen limit; Payroll's bucket must enforce the same cap server-side.
- Holiday calendar and HR helpdesk use only Payroll RPCs (ess_holidays, ess_my_tickets, ess_create_ticket, ess_reply_ticket); helpdesk attachments go to Payroll's private helpdesk-attachments bucket at <client_id>/<employee_id>/<uuid>.<ext>, because Payroll owns that data and its storage rule.
