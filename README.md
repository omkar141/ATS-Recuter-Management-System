# StaffFlow ATS

A responsive Applicant Tracking System workspace built with Next.js, React, TypeScript, Express, and MySQL. The Express service persists the current shared record format for the recruiting, staffing, bench, hotlist, H1B, placement, reporting, and administration modules.

## Run locally

Requirements: Node.js 20.9 or newer, npm, and a running MySQL server.

```bash
npm install
cp .env.example .env
```

Edit `.env` with the MySQL credentials for a database you created locally. `DATABASE_URL` is a connection string in this format: `mysql://USER:PASSWORD@127.0.0.1:3306/staffflow_ats`. URL-encode special characters in the username or password. No database password is stored in this repository. Set `BETTER_AUTH_SECRET` to a unique random value of at least 32 characters (for example, generate one with `openssl rand -base64 32`) and keep `BETTER_AUTH_URL=http://localhost:3000` for local development. SMTP can be configured in the signed-in workspace under **Settings → SMTP Settings**; the optional environment variables remain available as a fallback.

If the database does not exist yet, create it using your MySQL administrator account:

```sql
CREATE DATABASE staffflow_ats CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

Create the authentication and ATS business tables, then bootstrap the first admin:

```bash
npm run auth:migrate
npm run db:migrate
npm run auth:create-admin -- --email admin@yourcompany.com --name "Workspace Admin" --role admin
```

Run the app in two terminals from the project root:

```bash
npm run dev:backend
npm run dev
```

The Next.js app runs at [http://localhost:3000](http://localhost:3000); the Express API listens on port `4000`. The Next.js rewrite proxies `/api/ats/*` to Express. The API checks the same Better Auth MySQL session cookie used by the app. The admin command prompts for the initial admin password. After signing in, use **Manage users** from the profile menu to create team accounts. New users receive an expiring, one-time password setup link. Public self-registration is disabled. Users can request a password reset from the sign-in page.

### Database-free development preview

When MySQL is not configured, a temporary preview account can be enabled by setting `DEMO_LOGIN_ENABLED=true`, `DEMO_LOGIN_EMAIL`, `DEMO_LOGIN_PASSWORD`, and a random `DEMO_SESSION_SECRET` (at least 32 characters) in the ignored local `.env` file. This mode is available only when `NODE_ENV=development`; it displays sample records and keeps newly created rows in memory. It does not create a Better Auth account, use the Express API, or persist records. The demo sign-in page links to `/login/account` for a configured, database-backed workspace account; this is the mode required to use specialized forms and APIs. Never enable demo mode in production.

The API persists generic records plus dedicated Client/Vendor, Candidate, Requirement, Submission, Interview, Offer, Placement, Bench, Hotlist, and H1B workflows. Specialized creates and updates persist the main record, child rows, and activity in one transaction, and use optimistic version checks. Protected uploads accept PDF, DOC, DOCX, JPEG, and PNG files up to 10 MB; files are stored outside the public web root.

## Express API

All business endpoints require a valid Better Auth session cookie. The browser calls the same-origin `/api/ats/*` paths; Next.js proxies those requests to Express.

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Check API and database connectivity |
| `GET` | `/api/ats/records?module=Candidates` | List records for one module; optional `search` query |
| `GET` | `/api/ats/records/:id` | Read one record |
| `GET` | `/api/ats/records/:id/activity` | Read the record's creation and update history |
| `POST` | `/api/ats/records` | Create `{ "module", "name", "detail", "email", "status" }` |
| `PATCH` | `/api/ats/records/:id` | Update `name`, `detail`, `email`, or `status` |
| `DELETE` | `/api/ats/records/:id` | Delete a record |
| `GET` | `/api/ats/companies` | List Client/Vendor values for account lookups |
| `GET` | `/api/ats/companies/:id` | Read a Client/Vendor profile and repeat rows |
| `POST` | `/api/ats/companies` | Create a Client/Vendor profile with repeat rows |
| `PATCH` | `/api/ats/companies/:id` | Update a profile using its current `version` |
| `GET` | `/api/ats/candidates/:id` | Read a Candidate profile and repeat rows |
| `POST` | `/api/ats/candidates` | Create a Candidate profile with education, work history, references, and documents |
| `PATCH` | `/api/ats/candidates/:id` | Update a Candidate using its current `version` |
| `GET` | `/api/ats/requirements/lookups` | Load saved clients/vendors and workspace users |
| `GET` | `/api/ats/requirements/:id` | Read a Requirement and recruiter assignments |
| `POST` | `/api/ats/requirements` | Create a validated Requirement and recruiter assignments |
| `PATCH` | `/api/ats/requirements/:id` | Update a Requirement using its current `version` |
| `GET` | `/api/ats/submissions/lookups` | Load saved Candidates, active Requirements, and client contacts |
| `GET` | `/api/ats/submissions/:id` | Read a Submission and candidate snapshot |
| `POST` | `/api/ats/submissions` | Create a validated Submission or draft |
| `PATCH` | `/api/ats/submissions/:id` | Update a Submission using its current `version` |
| `GET` | `/api/ats/interviews/lookups` | Load eligible Submissions and workspace users |
| `GET` | `/api/ats/interviews/:id` | Read interview scheduling and feedback |
| `POST` | `/api/ats/interviews` | Create an Interview or draft |
| `PATCH` | `/api/ats/interviews/:id` | Update an Interview using its current `version` |
| `GET` | `/api/ats/offers/lookups` | Load eligible Submissions |
| `GET` | `/api/ats/offers/:id` | Read Offer and onboarding checklist |
| `POST` | `/api/ats/offers` | Create an Offer or draft |
| `PATCH` | `/api/ats/offers/:id` | Update an Offer using its current `version` |
| `POST` | `/api/ats/offers/:id/start-placement` | Create an idempotent Placement from an accepted Offer |
| `GET` | `/api/ats/placements/:id` | Read Placement details |
| `PATCH` | `/api/ats/placements/:id` | Update Placement status using its current `version` |
| `GET` | `/api/ats/bench/lookups` | Load saved Candidates and marketing owners |
| `GET` | `/api/ats/bench/:id` | Read a consultant Bench profile |
| `POST` | `/api/ats/bench` | Create a Bench profile or draft |
| `PATCH` | `/api/ats/bench/:id` | Update a Bench profile using its current `version` |
| `GET` | `/api/ats/hotlists/lookups` | Load saved Candidates for a campaign audience |
| `GET` | `/api/ats/hotlists/:id` | Read a Hotlist campaign |
| `POST` | `/api/ats/hotlists` | Create a Hotlist or draft |
| `PATCH` | `/api/ats/hotlists/:id` | Update a Hotlist using its current `version` |
| `GET` | `/api/ats/h1b/lookups` | Load H1B case references (admin only) |
| `GET` | `/api/ats/h1b/:id` | Read an H1B case with masked personal identifiers (admin only) |
| `POST` | `/api/ats/h1b` | Create an encrypted H1B case or draft (admin only) |
| `PATCH` | `/api/ats/h1b/:id` | Update an H1B case using its current `version` (admin only) |
| `POST` | `/api/ats/h1b/:id/reveal` | Reveal selected identifiers with a required reason and audit record (admin only) |
| `GET` | `/api/ats/master-data` | Read active admin-managed dropdown lists |
| `POST` | `/api/ats/master-data` | Add a dropdown value (admin only) |
| `PATCH` | `/api/ats/master-data/:id` | Change a label or deactivate/reactivate a value (admin only) |
| `POST` | `/api/ats/uploads` | Upload one `file` multipart field (PDF/DOC/DOCX/JPEG/PNG, up to 10 MB) |
| `GET` | `/api/ats/uploads/:id` | Download an uploaded file |
| `DELETE` | `/api/ats/uploads/:id` | Delete an uploaded file |

Generic create/update/delete is blocked for modules with dedicated domain APIs. Specialized records have dedicated forms/views and version conflict protection. Candidate resumes can be uploaded and parsed locally for contact-detail suggestions; suggested values only fill blank fields and must be reviewed before saving. Requirements include recruiter-credit validation; Submissions link saved candidates and active requirements; interview completion requires feedback; and only accepted Offers can start a Placement. Hotlist data is stored for internal campaign management: it does not send email. H1B personal identifiers are encrypted at rest with a key derived from `BETTER_AUTH_SECRET`, masked by default, and revealed only through an admin-only reason-required audited action. Changing `BETTER_AUTH_SECRET` without decrypting/re-encrypting existing case data makes those identifiers unrecoverable; arrange key backup and rotation before storing real data. Run `npm run db:migrate` after updating an existing database.

Dashboard and Reports summarize live records across ATS modules. Reports includes a filterable performance grid, owner/module/status/date filters, team delivery breakdowns, and CSV export; date periods are based on each record's last-updated timestamp.

Open [http://localhost:3000](http://localhost:3000). Before deploying, run:

```bash
npm run lint
npm run build
```

## Project structure

```text
backend/
  app.js              Express entry point, CORS, health endpoint, API routers
  auth.js             Better Auth session verification for API requests
  config/db.js        MySQL pool loaded from DATABASE_URL in .env
  db/schema.sql       ATS record and upload metadata tables
  middleware/         Authenticated API middleware
  routes/             Domain, record, master-data, and protected upload endpoints
  scripts/migrate.js  ATS business table migration
src/
  app/                Next.js routes, auth pages, and shared styles
  components/
    admin/            Account-management components
    ats/              Dashboard, modules, dialogs, sidebar, and topbar
    auth/             Shared auth shell and sign-in/reset forms
    ats-workspace.tsx ATS page composition and state
  lib/
    auth.ts           Better Auth, MySQL, roles, and session settings
    auth-client.ts    Browser authentication client
    auth-config.ts    Required deployment configuration checks
    ats-api.ts        Typed browser calls to the Express records API
    ats-data.ts       Module definitions and table configuration
    email.ts          SMTP email delivery
    smtp-settings.ts  Encrypted workspace SMTP configuration
```

## Authentication setup

Authentication uses Better Auth with MySQL-backed users and sessions. Passwords are hashed by Better Auth; cookies are HTTP-only and secure in production. Reset/setup links are single-use and expire according to Better Auth’s password-reset token policy. Password reset revokes active sessions. Admin-only account creation is enforced on the server as well as in the UI.

`BETTER_AUTH_URL` must be the exact public application origin (use HTTPS in production). Set `DATABASE_SSL=true` when the MySQL provider requires TLS. Configure valid SMTP credentials and a sender address in **Settings → SMTP Settings** before inviting users or sending reset emails. The SMTP password is encrypted in MySQL using `BETTER_AUTH_SECRET`; it is not returned to the browser. Do not commit `.env` or paste real secrets into source control.

## Go-live checks and limitations

For AWS Amplify deployment, follow [the production setup guide](./docs/aws-amplify-production.md). The frontend needs a production MySQL/auth configuration, and the Express API must be deployed separately and set as `API_URL`; Amplify does not start `backend/app.js` automatically.

These workflows are implemented, but this repository change is not a substitute for deployment verification. Before production use, apply the schema to a production-like MySQL instance, run the full build/test suite, verify outbound SMTP and backup/restore procedures, and complete authorized end-to-end checks with representative data. Role/record-level authorization beyond the H1B admin boundary, retention controls, malware scanning for uploads, and a tested H1B key-rotation/recovery procedure still need to be established. The exact H1B stage labels should be confirmed against the organization's approved process before rollout.
