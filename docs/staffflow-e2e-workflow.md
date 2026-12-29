# StaffFlow ATS — End-to-End Workspace Workflow

This guide explains the current StaffFlow ATS experience from first sign-in through sign-out. It covers the standard recruiter journey, each workspace module, administrator setup, reporting, and the practical checks to use at each stage.

## 1. What the workspace does

StaffFlow keeps recruiting and staffing records connected:

1. Set up a client or vendor account and its contacts.
2. Create a candidate profile and confirm consent and availability.
3. Open a client requirement and assign recruiter ownership/credits.
4. Submit an eligible candidate to an active requirement.
5. Schedule interviews and record feedback.
6. Track an offer and onboarding checklist.
7. Start a placement from an accepted offer, then maintain its status.
8. Use Bench, Hotlists, H1B, Dashboard, and Reports for related operations.

The production-style workspace stores records in MySQL. The optional development demo is a separate preview path: it shows sample records and keeps edits in browser memory; it does not use Better Auth or the Express API and changes are not persisted. H1B and specialized workflow forms require the database-backed workspace.

## 2. Before signing in

### Database-backed local workspace

The application needs Node.js 20.9+, npm, and a running MySQL server. The local `.env` must contain a working `DATABASE_URL`, `BETTER_AUTH_URL` matching the browser origin, and a `BETTER_AUTH_SECRET` of at least 32 characters. The database must have both authentication and ATS schemas migrated. The initial administrator is created with the project’s admin bootstrap command; public self-registration is disabled.

Start both services from the project root in separate terminals:

```bash
npm run dev:backend
npm run dev
```

The Express API listens on port 4000; Next.js serves the browser UI (normally port 3000, or the next available port if 3000 is already occupied). Next.js forwards same-origin `/api/ats/*` calls to Express. A successful page load alone does not prove the API/database are ready; the Dashboard should finish loading, and the API health endpoint is `/api/health`.

### Optional database-free development demo

For a UI-only preview, set `DEMO_LOGIN_ENABLED=true`, `DEMO_LOGIN_EMAIL`, `DEMO_LOGIN_PASSWORD`, and a random `DEMO_SESSION_SECRET` (at least 32 characters) in the ignored local `.env`, and run in development. Never enable demo mode in production. Its records are temporary, and specialized forms/API workflows are not available.

## 3. Sign in and recover access

1. Open the application origin and go to `/login` if the sign-in page is not already displayed.
2. Enter the administrator-issued work email and password, then choose **Sign in**.
3. On success, the app returns to `/` and opens the Dashboard. The browser receives an HTTP-only session cookie; normal app/API requests use that session.
4. If the account is inactive or the credentials are incorrect, verify the email/password with the workspace administrator. If sign-in is blocked by an origin policy, use the exact configured `BETTER_AUTH_URL` origin (for example, do not mix `localhost` and `127.0.0.1`).
5. To recover a password, select **Forgot password?**, enter the work email, and request a reset link. The response intentionally does not disclose whether that email has an account. Follow the emailed, expiring link at `/reset-password`, enter and confirm a new password (12–128 characters), and return to sign in. A successful password reset revokes existing sessions.

New teammates do not self-register. An administrator invites them from **Manage users**; they receive a unique, expiring password setup/reset link by email.

## 4. Workspace orientation and common controls

### Navigation

The left navigation is grouped as:

| Group | Areas | Purpose |
| --- | --- | --- |
| Workspace | Dashboard, My Work | Overview and attention queue |
| Talent & delivery | Requirements, Candidates, Submissions, Interviews & Offers, Clients & Vendors, Bench, Hotlists, H1B | Recruiting and staffing records |
| Operations | Placements, Reports, Settings (admins) | Delivery tracking, analytics, and configuration |

On narrow screens, use the menu button to open/close navigation. Selecting a section clears the global search and loads that module. Admin-only H1B/Settings and per-role module grants control what appears and what actions are allowed; a hidden menu item is not an invitation to bypass permissions.

### Search, lists, and record details

- Use the top-bar search to narrow the current module’s records. Reports has its own report-grid search.
- Module pages show a record count, a status filter, and a table. Select a row (or its open chevron) to view its detailed drawer/profile.
- The record drawer is the place to inspect linked fields, edit a record when allowed, and review available history/activity. Specialized modules open their dedicated profile drawers rather than the generic record editor.
- Use the module’s create action to open its specialized form. Forms may provide **Save draft** and a normal save; some also provide **Save and add another**. Drafts are for incomplete work and should be revisited before treating a record as active/ready.
- A save validates required fields and related references. If another user changed the record after it was opened, version checks can reject the save as a conflict; reload the latest record, reconcile the changes, and retry.
- Deletes are permission-gated and should be treated as removal of the selected record; dedicated business modules do not use the generic create/update API.

### Top bar

- **Search records** searches the current module.
- **Notifications** currently displays an empty-state message; workspace notifications are not yet supplied.
- The theme control switches light/dark appearance for the current UI state.
- The profile menu shows the signed-in identity, links admins to **Manage users**, and contains **Sign out**.

## 5. Main recruiting lifecycle (recommended E2E path)

The sequence below is the most useful end-to-end test of the core workflow. Use representative test data and follow your company’s consent, privacy, and approval rules.

### Step A — Create the client/vendor account

1. Open **Clients & Vendors** and choose **Add client** or **Add vendor**.
2. Set the record type and enter the legal name; add DBA/trade name, company type, industry, website, status, account owner, and parent account as relevant.
3. Add one or more locations and contacts. Mark the primary contact where applicable. Contact name/email are required for contact rows.
4. Record commercial terms as relevant: payment terms, billing email, VMS name/fee, allowed engagement types, visa restrictions, background/drug checks, submission limits, conversion terms, submission format, interview process, and hotlist opt-in.
5. For vendors, complete vendor type and compliance details such as tax ID, W-9, COI, expiry, tier, and skills as applicable. Sensitive tax identifiers are not displayed as ordinary plain text.
6. Save a draft if incomplete, or save the profile. Reopen it to confirm account and repeat-row details persisted. These accounts/contacts become lookups in downstream forms.

### Step B — Add and prepare a candidate

1. Open **Candidates** → **Add candidate**.
2. Optionally upload a resume (PDF, DOC, DOCX, JPEG, or PNG, maximum 10 MB). Resume parsing proposes contact details; it only fills blank fields. Review every suggestion and correct the profile before saving. It is not an automated screening or approval decision.
3. Complete identity/contact, location/relocation/work-mode preference, work authorization/expiry, professional history, experience, primary/secondary skills, summary/certifications, rates, availability/notice, source/referral, and tags/notes.
4. Add repeat rows as appropriate for education, work history, references, and documents. Attachments are protected uploads, not public links.
5. Record consent accurately. `Do not contact` is a separate control; do not use a candidate for outreach when the applicable consent/permission is absent. If C2C is selected, choose the C2C vendor and vendor contact.
6. Save the candidate. Reopen the profile and verify consent, availability, work authorization, contact details, skills, and resume/document rows. A candidate profile is now selectable from submission, bench, hotlist, and H1B workflows where applicable.

### Step C — Open the requirement

1. Open **Requirements** → **New requirement**.
2. Select the client and, where relevant, end client, vendor, and client contact. Add client job ID, source, and received date.
3. Describe the role: title/domain, experience, education/certifications, job description, must-have and nice-to-have skills.
4. Set work location/mode and local-only constraint; engagement types; duration, extension possibility, start date, number of openings, priority, deadline, and maximum submissions.
5. Enter commercial/screening terms when known (bill/pay/salary ranges, overtime, clearance, interview rounds/mode, visas allowed, background/drug checks).
6. Assign recruiters and their credits/ownership as the form requires. The server validates recruiter-credit rules; resolve validation feedback rather than saving inconsistent allocation.
7. Set status (commonly Draft until approved/ready, then Active). Save, reopen, and verify the client, job terms, assigned recruiters, openings, and status. Only active requirements are eligible for the normal submission lookup.

### Step D — Create a candidate submission

1. Open **Submissions** → **New submission**.
2. Choose a saved candidate and an active requirement. The candidate/requirement link is the parent relationship; review the carried candidate snapshot (authorization, location, experience, availability) and adjust only when the form permits and the source is correct.
3. Choose engagement type and enter the pay rate plus bill rate, burden, vendor fee, or other package details as appropriate. Confirm the values, units, and client/vendor relationship before saving.
4. Select client contact and submission method (email/VMS/portal), record Right to Represent state and consent, add cover note and screening notes, and record technical/communication ratings if used.
5. Set the correct workflow stage. Draft/Pending Approval can represent work not yet authorized for submission; use the actual Submitted stage only after required internal and candidate approvals are complete and the submission is sent through the company’s external channel.
6. Save and reopen. Confirm the candidate, requirement, client contact, terms, stage, and snapshot. The app tracks the record; the workflow does not itself send the external candidate submission.

### Step E — Schedule interviews and capture feedback

1. Open **Interviews & Offers** → **Schedule interview** (or create an Interview from the record-type selector).
2. Select an eligible saved submission, round number, interview type, date/time, timezone, duration, and mode. Add meeting URL or onsite location/dial-in details, panel members, and preparation notes.
3. The `Calendar invite request recorded` setting records the request. It does not itself guarantee an email/calendar invite is delivered.
4. Save the interview. When the meeting is done, reopen it and change status to **Completed** and enter feedback/comments and next step. Completion requires feedback. For a canceled/no-show/rescheduled interview, use the matching status and update scheduling details rather than marking it completed.
5. Reopen to confirm date, timezone, panel, status, feedback, and next step. The submission and interview stay linked for traceability.

### Step F — Create and resolve an offer

1. From **Interviews & Offers**, choose the record type **Offer**.
2. Link the eligible submission; enter offer date, engagement type, pay or salary, rate unit, bill rate, and start/end dates as applicable.
3. Record status/decision and attach offer or signed-offer documents where provided. Build onboarding checklist rows with item, status (Pending/In Progress/Completed/Not Applicable), owner, and due date.
4. Save a draft while terms are being negotiated. Update the same Offer as it moves through your real process; do not mark accepted until the candidate/client acceptance is confirmed.
5. After acceptance, open the offer and use **Start placement**. The backend only allows accepted offers to start a placement and the operation is idempotent (repeating it should not create a second placement). Review the resulting Placement.

### Step G — Track the placement

1. Open **Placements** and inspect the placement created from the accepted offer.
2. Confirm candidate, client, engagement type, rate, start/end dates, owner, and any relevant terms copied from the offer.
3. Update the placement status as delivery changes (for example, active, extension review, completed/ended as the configured process allows). Updates use a version check; reload first if a conflict is reported.
4. Use the record list and Reports to review active assignments and approaching end dates. A placement represents staffing delivery after an accepted offer; an offer that is not accepted must not be converted into a placement.

## 6. Other operational workflows

### My Work

Open **My Work** to review the displayed tasks/follow-ups/interview reminders and related record references. In the current implementation this page is a seeded task list rather than a persisted task-management module: it is useful as a reference/queue view, but task completion, assignment, and due-date editing are not implemented as a full CRUD workflow.

### Bench management

1. Open **Bench** → **Add consultant** and select a saved candidate.
2. Set bench start date, work authorization, location, availability, marketing owner, status, skills, and internal marketing notes.
3. Save and revisit the profile as availability/status changes. Bench tracks consultant availability and ageing; it does not replace the Candidate profile or create a placement.

### Hotlist campaign management

1. Open **Hotlists** → **Build hotlist**.
2. Enter campaign title/status and, optionally, schedule time, campaign criteria, and description.
3. Search/select the intended saved candidates and affirm that required consent is confirmed for the selected audience. Honor each candidate’s contact restrictions and the client/account opt-in.
4. Save the campaign, then review its selected audience and schedule/status in the Hotlist drawer.

**Important:** Hotlists are internal campaign records only. Saving or setting a campaign to Scheduled/Completed does not send email. Use an authorized external campaign/email process separately and update the internal record to reflect what actually happened.

### H1B case tracking (administrator only)

1. An administrator opens **H1B** → **New H1B case** and selects a candidate, case owner, client/requirement, and attorney when relevant.
2. Track case stage, LCA status, decision, US/premium/counsel flags, notes, documents/checklist statuses and expiry dates, plus filing/legal/premium/other cost rows.
3. Save a draft while collecting information; update the stage and case fields as the matter progresses. Keep documents and case notes current.
4. Date of birth, passport number, and SSN are encrypted at rest and masked by default. To reveal a selected identifier, enter a business reason and use **Reveal**. The server records the audited reveal; only admins can access this area.

H1B is sensitive case tracking, not legal advice or a substitute for counsel’s approved process. Back up/secure `BETTER_AUTH_SECRET`; changing it without a planned data re-encryption/key-rotation procedure can make existing encrypted identifiers unrecoverable.

### Dashboard

Use the Dashboard as the start-of-day overview. Select a date period (Last 7 days, Last 30 days, This quarter, or All time) to update activity context. The metric cards show open requirements, candidates, submissions, and placements updated in the period; shortcuts jump to common modules. Submission-stage counts, top owner delivery, and the most recently updated records help identify work to open next. These are live summaries of records/last-updated timestamps, not a separate forecasting engine.

### Reports and CSV export

1. Open **Reports** and choose the reporting period.
2. Review record totals, open requirements, submissions, interviews, placements, activity by module, and performance by owner.
3. Narrow the data grid with text search and module/status/owner filters. Module bars can apply a module filter; **Clear filters** restores the default period and removes filters.
4. Open a result to go to the corresponding module/record.
5. Select **Export CSV** to download the currently filtered grid (`staffflow-performance-report.csv`). Check period and filters before sharing the export; it contains record-level information.

The reporting period uses each record’s last-updated timestamp. Reports summarize current loaded records and do not claim to calculate a formal conversion cohort unless that metric is specifically shown.

## 7. Administrator workflow

### Manage users

1. Open the profile menu → **Manage users**.
2. Confirm outgoing email is configured first (Settings → SMTP Settings, or valid environment fallback).
3. Enter the teammate’s name and work email and submit the invitation. The account is created with a one-time password setup link request; the teammate sets their own password.
4. Review the workspace account list. Public self-registration is disabled. The user list page shows up to 100 accounts.

### Settings → Forms & Permissions

Admins can choose a supported module and configure built-in/custom fields: display order/visibility, label/type/options, required and validation rules, help/placeholder text, and role-specific editable/read-only/hidden behavior. Save the form configuration and verify the module form reflects the change. Dropdown values are managed from master data where applicable. Be cautious with required fields or hiding fields: they affect future data entry and can make records harder to complete.

### Settings → Roles & Users

1. Select an existing role or create a role key/name/description.
2. For each supported module, grant only needed actions: view, create, edit, delete, or manage.
3. Save the role, then assign it to each non-admin user in the Users section. Admin accounts retain administrator access.
4. Verify the target user sees only the intended modules/actions. Dashboard, My Work, and Reports are generally visible independently of per-module grants; H1B remains admin-only.

### Settings → SMTP Settings

Configure host, port, username, sender email, password, and TLS mode; save/test according to the panel’s controls. SMTP is required for teammate invitation/setup and password reset email delivery. Stored workspace SMTP credentials are encrypted server-side; they are not returned to the browser. If using environment-based settings, follow the deployment configuration instead.

## 8. Data integrity, privacy, and troubleshooting

- **Dashboard/login says database unavailable:** start MySQL, verify `.env` `DATABASE_URL`/credentials/database, apply auth and ATS migrations, then restart/reload the app. Database-backed authentication and API records depend on MySQL.
- **API errors despite the UI loading:** confirm `npm run dev:backend` is running, port 4000 is available, and the app origin matches CORS/auth configuration. `/api/health` checks API plus database connectivity.
- **A module is missing or a button is unavailable:** confirm the signed-in account role and module permissions with an admin. H1B and Settings require admin role.
- **A lookup has no options:** create/activate the related Client/Vendor, Candidate, Requirement, contact, or user first; several workflows only show saved and eligible parent records.
- **A save is rejected:** resolve required-field, eligibility, recruiter-credit, consent, status, or business-rule errors shown by the form. For a version conflict, reload and reconcile the latest record before retrying.
- **Upload rejected:** supported types are PDF, DOC, DOCX, JPEG, PNG; max file size is 10 MB. Uploads require an authenticated account and are stored outside the public web root.
- **Email did not arrive:** verify SMTP credentials, sender, port/TLS and mail-provider delivery logs. A UI success message means the request was accepted by the configured application flow, not proof of inbox delivery.
- **Do not treat a saved internal record as an external action:** submissions are tracked but not sent to the client automatically; interview invite request is recorded but not necessarily sent; Hotlists do not send email.
- **Concurrent edits:** specialized records use optimistic version checks. Refresh the record and merge intentional edits; avoid blindly retrying a stale update.

The application provides session-based access and an admin boundary for H1B, but each organization should still establish appropriate data handling, retention, backup, access-review, and incident procedures before production use.

## 9. Sign out

1. Finish or save the current record and close any unsaved form. In demo mode, unsaved/in-memory changes are temporary and will be lost when the demo session ends.
2. Open the avatar/profile menu in the top-right corner.
3. Select **Sign out** and wait for the app to return to `/login`.
4. If sign-out reports an error, retry. For a database-backed session, sign-out invalidates the Better Auth session; for demo mode, it clears the demo session. Close the browser tab afterward if appropriate, especially on a shared device.
5. To verify logout, revisit `/`; the app should show the sign-in page rather than the authenticated workspace.

## 10. Compact acceptance run

For a clean functional walkthrough, use a test account and test data:

1. Sign in; confirm Dashboard loads without database/API error.
2. Create a client with a contact; create a candidate with consent and availability; reopen both.
3. Create an Active requirement assigned to a recruiter; verify a candidate/requirement lookup appears in Submissions.
4. Create a submission, record its stage, schedule an interview, then complete it with feedback.
5. Create an Offer from the submission, mark it accepted only after acceptance is real, and start a Placement. Verify that placement appears in Placements.
6. Add/update a Bench profile and save a consent-confirmed Hotlist draft; verify the Hotlist did not send email.
7. Review Dashboard/Reports, apply filters, export the filtered CSV, and open one result.
8. If testing as admin, verify role/user/form/SMTP settings and H1B access/audited reveal only with non-sensitive test data.
9. Sign out and confirm `/` redirects to sign-in.

This run validates the primary UI/database path; it does not replace production SMTP delivery checks, backup/restore tests, security review, or organization-specific approval checks.
