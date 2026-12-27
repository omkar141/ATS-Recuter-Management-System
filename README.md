# StaffFlow ATS

A responsive Applicant Tracking System workspace built with Next.js, React, TypeScript, Express, and MySQL. The Express service persists the current shared record format for the recruiting, staffing, bench, hotlist, H1B, placement, reporting, and administration modules.

## Run locally

Requirements: Node.js 20.9 or newer, npm, and a running MySQL server.

```bash
npm install
cp .env.example .env
```

Edit `.env` with the MySQL credentials for a database you created locally. `DATABASE_URL` is a connection string in this format: `mysql://USER:PASSWORD@127.0.0.1:3306/staffflow_ats`. URL-encode special characters in the username or password. No database password is stored in this repository. Set `BETTER_AUTH_SECRET` to a unique random value of at least 32 characters (for example, generate one with `openssl rand -base64 32`), keep `BETTER_AUTH_URL=http://localhost:3000` for local development, and configure SMTP for password setup/reset emails.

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

When MySQL is not configured, a temporary preview account can be enabled by setting `DEMO_LOGIN_ENABLED=true`, `DEMO_LOGIN_EMAIL`, `DEMO_LOGIN_PASSWORD`, and a random `DEMO_SESSION_SECRET` (at least 32 characters) in the ignored local `.env` file. This mode is available only when `NODE_ENV=development`; it displays sample records and keeps newly created rows in memory. It does not create a Better Auth account, use the Express API, or persist records. Never enable this mode in production.

The API persists the current generic module record fields and supports authenticated list, read, create, update, and delete operations. Protected file upload/download/delete endpoints accept PDF, JPEG, and PNG files up to 10 MB; files are stored outside the public web root. The upload API is ready for use by a future document UI.

## Express API

All business endpoints require a valid Better Auth session cookie. The browser calls the same-origin `/api/ats/*` paths; Next.js proxies those requests to Express.

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Check API and database connectivity |
| `GET` | `/api/ats/records?module=Candidates` | List records for one module; optional `search` query |
| `GET` | `/api/ats/records/:id` | Read one record |
| `POST` | `/api/ats/records` | Create `{ "module", "name", "detail", "email", "status" }` |
| `PATCH` | `/api/ats/records/:id` | Update `name`, `detail`, `email`, or `status` |
| `DELETE` | `/api/ats/records/:id` | Delete a record |
| `POST` | `/api/ats/uploads` | Upload one `file` multipart field (PDF/JPEG/PNG, up to 10 MB) |
| `GET` | `/api/ats/uploads/:id` | Download an uploaded file |
| `DELETE` | `/api/ats/uploads/:id` | Delete an uploaded file |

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
  routes/             Records and protected upload endpoints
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
```

## Authentication setup

Authentication uses Better Auth with MySQL-backed users and sessions. Passwords are hashed by Better Auth; cookies are HTTP-only and secure in production. Reset/setup links are single-use and expire according to Better Auth’s password-reset token policy. Password reset revokes active sessions. Admin-only account creation is enforced on the server as well as in the UI.

`BETTER_AUTH_URL` must be the exact public application origin (use HTTPS in production). Set `DATABASE_SSL=true` when the MySQL provider requires TLS. Configure valid SMTP credentials and a sender address before inviting users or sending reset emails. Do not commit `.env` or paste real secrets into source control.

## Current go-live boundary

Login, logout, admin provisioning, and password recovery use Better Auth and MySQL. Generic module records and upload metadata are persisted by Express. Domain-specific workflows (for example, candidate profiles, requirement/submission relationships, immigration case checklists, audit history, and reporting) still need dedicated schemas and APIs. Before production use with real candidate, client, or immigration data, add those domain models, role/record-level authorization, audit logging, retention controls, malware scanning for uploads, backups, and end-to-end testing.
