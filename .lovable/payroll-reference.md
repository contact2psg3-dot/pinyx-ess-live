# Pinyx Payroll reference — UI-first phase
Read-only snapshot: project 54b19e10-dad5-4d57-9abf-fd46b452a347, commit 303af93e. No source, data or settings modified.

- Employee code provisioning lives in `src/lib/admin.functions.ts`; employee_logins links user, employee and client. Provisioned accounts require first-time password replacement. ESS live sign-in remains disconnected; demo entry is explicitly separate. Employee-login uses the company UUID and employee code to derive a tenant-scoped synthetic login address in employee-access.ts. The short demo company label is not asserted to be a live company credential.
- Payroll approval page `src/routes/_authenticated/approvals.tsx` uses client-scoped ess_requests, employees, employee_logins and ess_decision_events. Pending requests are normally decidable; owners can override Rejected to Approved with a reason. Existing leave-overlap checks and daily-attendance updates remain in payroll, not ESS.
- Manager assignment is employees.manager_employee_id, selected within the active client in the payroll employee page. Demo manager actions use a fixed fictional reporting scope and exclude self decisions.
- Existing request kinds include leave, regularise, reimbursement, it_declaration and overtime. Other interfaces in ESS are disconnected workflow demonstrations, not asserted production capabilities or invented live hierarchies.
- Generated payroll types expose employee/tenant relationship fields and my_employee_id. No migration directory is present in the snapshot, so deployed policies and live schema enforcement could not be verified. No database calls were attempted.
- Actual client names and private payroll records are not in checkout. Fictional Pinyx Demo names remain. Real names require an uploaded export or the separately approved integration.
- Profile, payslip, documents, attendance and requests use isolated in-memory adapters. Refresh resets the demo; no credentials, salary or identities are persisted or cached.

## Review limitations
Safe offline fallback can only be verified on a published app, because service workers deliberately do not register in editor previews. Hindi preference is prepared, not full translation. Real multi-company policies, geofence/selfie verification, multilevel decisions, protected document storage, push delivery and hosted sign-in require later authorized integration.
