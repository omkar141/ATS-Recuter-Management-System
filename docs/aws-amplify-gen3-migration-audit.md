# AWS Amplify Gen 3 Migration Audit and Plan

**Audit date:** 2026-12-29  
**Scope:** Repository source/configuration review and initial Phase 3 configuration for the requested AWS Amplify Gen 3 migration. No AWS resources were provisioned, no database or production data was accessed or changed, and no deployment was run.

## Executive Summary

The application is a Next.js 16 / React 19 ATS frontend plus a separately run Express 5 API. Both server applications use direct SQL through `mysql2`; there is no Prisma or Drizzle ORM. Better Auth 1.7 is self-hosted in the Next.js app and initialized again in Express, sharing the MySQL database and secret. Business APIs, file handling, and permissions are implemented in Express.

The repository already has an Amplify Gen 3-style Next.js adapter configuration in `amplify.jsonc`, but this config builds/hosts the frontend and does not provision or host `backend/app.js`. `next.config.ts` proxies ATS API requests to a separately deployed Express service. Thus, the present Amplify configuration is not the requested managed backend migration.

The migration has substantial, bounded impact: convert 32 ATS business tables and the Better Auth-owned schema; translate MySQL SQL and migrations across backend routes; preserve the current HTTP contracts and authorization behavior; move durable files from local disk to S3; and select a compatible managed server runtime for the Express/business API. Production row counts, database state, AWS account resources, backups, and service-region capabilities cannot be established from this source-only audit.

**No production data or secrets were accessed.** The workspace contains `.env.example`, not a production database connection. No claim is made that the production database is empty or backed up.

## 1. Current Architecture

| Area | Current implementation | Migration impact |
|---|---|---|
| Frontend | Next.js 16 App Router, React 19, TypeScript, Tailwind CSS 4 | Amplify Next.js adapter is present. Validate Gen 3 SSR/runtime and build support for this exact Next.js configuration. ATS sections are mostly client-side sections in one workspace, not distinct page routes. |
| Business API | Express 5 in `backend/app.js`, separately started with `npm run dev:backend` | Must be hosted as a managed server function/runtime or an explicitly approved AWS service. The current frontend rewrite does not package it. Preserve all API paths/methods. |
| Database access | `mysql2/promise`, direct SQL in backend routes and two pool modules | No ORM exists to preserve. PostgreSQL requires a driver/config change and query/schema/migration conversion. |
| Authentication | Better Auth, email/password, admin plugin; initialized in Next.js and Express | Current Better Auth instance is self-hosted, backed by MySQL. Confirm the exact Gen 3 managed-auth/Better Auth product contract, adapter, session sharing, and schema migration before selecting the cutover design. |
| ATS data | 32 MySQL business tables in `backend/db/schema.sql` | Preserve records, IDs, relationships, indexes, constraints, and JSON semantics. Existing production data must be inventoried and backed up before migration. |
| File storage | Multer writes to `UPLOAD_DIR`; metadata is in `ats_uploads` | Local disk is not durable serverless storage. Migrate bytes to S3 and store stable object keys/metadata in PostgreSQL. |
| Email | Nodemailer SMTP; environment or admin-configured SMTP | Preserve SMTP workflows and encrypted config, with secrets held in managed secret storage. |
| Hosting/config | `amplify.jsonc` runs `@aws-amplifygen3/adapter-nextjs`; production and preview entries are empty | Existing config is frontend hosting only. It does not declare the DB, auth, S3, or business API resources. |

### Repository Entry Points

- Frontend routes: `/`, `/login`, `/login/account`, `/forgot-password`, `/reset-password`, `/admin/users`.
- Next API route handlers: `/api/auth/*`, `/api/admin/smtp` (`GET`, `PUT`, `POST`), `/api/demo-auth/login` (`POST`), `/api/demo-auth/logout` (`POST`), `/api/health` (`GET` fallback), and `/api/ats/*` fallback. The health and ATS paths are normally rewritten to Express when `API_URL` is configured; the local catch-all ATS handler returns a service-unavailable fallback.
- Express endpoint inventory is in the next section. `/api/health` is separate from the session-protected `/api/ats/*` routers.

## 2. API Endpoint Inventory

All paths below are under `/api/ats`, unless explicitly marked. Every listed ATS router is mounted behind session authentication. Module-specific authorization is applied by individual routers/middleware.

| Resource | Current endpoint patterns |
|---|---|
| Health | `GET /api/health` |
| Generic records | `GET /records?module=…`, `GET /records/:id`, `GET /records/:id/activity`, `POST /records`, `PATCH /records/:id`, `DELETE /records/:id` |
| Companies | `GET /companies`, `GET /companies/:id`, `POST /companies`, `PATCH /companies/:id` |
| Candidates | `GET /candidates/:id`, `POST /candidates`, `PATCH /candidates/:id` |
| Requirements | `GET /requirements/lookups`, `GET /requirements/:id`, `POST /requirements`, `PATCH /requirements/:id` |
| Submissions | `GET /submissions/lookups`, `GET /submissions/:id`, `POST /submissions`, `PATCH /submissions/:id` |
| H1B | `GET /h1b/lookups`, `GET /h1b`, `GET /h1b/:id`, `POST /h1b`, `PATCH /h1b/:id`, `POST /h1b/:id/reveal` |
| Interviews | `GET /interviews/lookups`, `GET /interviews`, `GET /interviews/:id`, `POST /interviews`, `PATCH /interviews/:id` |
| Offers | `GET /offers/lookups`, `GET /offers`, `GET /offers/:id`, `POST /offers`, `PATCH /offers/:id`, `POST /offers/:id/start-placement` |
| Placements | `GET /placements`, `GET /placements/:id`, `PATCH /placements/:id` |
| Bench | `GET /bench/lookups`, `GET /bench/:id`, `POST /bench`, `PATCH /bench/:id` |
| Hotlists | `GET /hotlists/lookups`, `GET /hotlists/:id`, `POST /hotlists`, `PATCH /hotlists/:id` |
| Master data | `GET /master-data`, `POST /master-data`, `PATCH /master-data/:id` |
| Form configs | `GET /form-configs`, `GET /form-configs/:module`, `PUT /form-configs/:module`, `POST /form-configs/:module/reset` |
| Uploads | `POST /uploads`, `POST /uploads/:id/parse-resume`, `GET /uploads/:id`, `DELETE /uploads/:id` |
| Access | `GET /access/me`, `GET /access/roles`, `POST /access/roles`, `PATCH /access/roles/:roleKey`, `GET /access/users`, `PUT /access/users/:userId/role` |

The API implementation is organized in `backend/routes/*.js`, mounted in `backend/app.js`; frontend calls are centralized primarily in `src/lib/ats-api.ts`. Keep these paths, methods, response contracts, status/error semantics, and business transactions stable unless an equivalent versioned replacement is explicitly reviewed.

## 3. Database And MySQL Findings

### Driver, ORM, and schema ownership

- Runtime driver: `mysql2/promise` from `backend/config/db.js` and `src/lib/database.ts`.
- ORM: none. SQL is authored directly in routes and shared database helpers.
- ATS schema: `backend/db/schema.sql` defines 32 business tables. Better Auth owns a separate schema generated by its migration command; the source schema does not declare its auth tables.
- Migration commands: `npm run db:migrate` and `npm run auth:migrate`. `backend/scripts/migrate.js` executes schema statements, adds two compatibility changes, seeds master data, creates the default Recruiter role, and assigns it to non-admin users. It assumes Better Auth's backtick-quoted `user` table exists.
- The schema loader splits on semicolons and is not a versioned migration framework. Existing-database changes are handled by ad hoc checks. PostgreSQL should use ordered, versioned, reviewed migrations with a recorded schema version.

### ATS tables and relationship map

The 32 ATS tables are:

`ats_records`, `ats_record_activity`, `ats_form_configs`, `ats_smtp_config`, `ats_companies`, `ats_company_locations`, `ats_company_contacts`, `ats_company_contracts`, `ats_candidates`, `ats_candidate_education`, `ats_candidate_work_history`, `ats_candidate_references`, `ats_candidate_documents`, `ats_requirements`, `ats_requirement_recruiters`, `ats_master_data`, `ats_uploads`, `ats_submissions`, `ats_interviews`, `ats_interview_panel`, `ats_interview_feedback`, `ats_offers`, `ats_offer_onboarding_items`, `ats_placements`, `ats_bench_profiles`, `ats_hotlists`, `ats_h1b_cases`, `ats_h1b_documents`, `ats_h1b_costs`, `ats_h1b_reveal_log`, `ats_access_roles`, and `ats_user_access_roles`.

Relationship groups and constraints:

- `ats_records` is the shared parent for company, candidate, requirement, submission, interview, offer, placement, bench, hotlist, and H1B case records. These parent-child foreign keys mostly cascade on parent deletion. Record activity refers to a record ID but has no declared FK.
- Company children: locations, contacts, and contracts cascade from companies. Requirements can reference client/end-client/vendor companies and company contacts; candidates can refer to a vendor ID.
- Candidate children: education, work history, references, and documents cascade from a candidate. Submissions reference candidates, requirements, and client contacts.
- Requirement recruiter assignments cascade from requirements and have a unique `(requirement_id, user_id)` constraint.
- Interviews reference submissions and own panel/feedback rows; feedback is unique per interview. Offers reference submissions and own onboarding rows. Placements reference one offer uniquely, plus submission, candidate, optional requirement and client.
- Bench entries optionally reference candidates. Hotlists hold candidate IDs as JSON rather than normalized FK rows.
- H1B cases can reference candidate, client, and requirement; documents, costs, and reveal-log entries cascade from the case. H1B personal data is encrypted/masked JSON. H1B reveal actions are separately audited.
- User access assignments point to a role with update cascade/delete restriction. Auth user IDs are also used in ATS data, but most ATS-to-user relationships are not database foreign keys.
- Unique/index constraints cover lookup and workflow paths such as module/update time, names/email, requirement status/deadline, candidate/requirement submission lists, interview dates, offer status, placement dates, H1B owner/stage/action date, access roles, and ordered child rows. Preserve and retest these access paths.

### MySQL-specific surface to convert

Confirmed source/schema/query features include:

- `mysql2` pool configuration and `mysql://` URL validation; MySQL placeholder syntax (`?`) and driver result tuple conventions.
- Schema types/clauses: `CHAR(36)`, `JSON`, `ENUM`, `MEDIUMTEXT`, `DATETIME(3)`, `ON UPDATE CURRENT_TIMESTAMP(3)`, `UNSIGNED` numeric types, inline `INDEX`, `UNIQUE KEY`, and MySQL constraint DDL syntax.
- Migration syntax: `INFORMATION_SCHEMA` + `DATABASE()`, `INSERT IGNORE`, `UUID()`, `ON DUPLICATE KEY UPDATE`, `VALUES(...)`, and backtick-quoted `user` table.
- Query features: `JSON_CONTAINS`, `JSON_QUOTE`, `JSON_EXTRACT`, `JSON_UNQUOTE`, `CAST(... AS CHAR)`, plus MySQL JSON serialization/driver return assumptions.
- Transaction and result handling is coupled to `mysql2` APIs in `backend/db/transactions.js` and route files.

Expected PostgreSQL translations to validate against the chosen PostgreSQL 17 service:

| Existing MySQL construct | PostgreSQL migration direction |
|---|---|
| `CHAR(36)` IDs | Preserve all existing values. Prefer PostgreSQL `uuid` only after validating every value and all mixed-width auth/user references; otherwise use `text`/`varchar` consistently to avoid lossy coercion. |
| `JSON` columns | `jsonb` for queryable JSON, preserving JSON shape and `null` semantics; convert JSON predicates/operators and serialization explicitly. |
| `ENUM` | `text` plus `CHECK` or PostgreSQL enum types. Inventory all values and plan enum evolution before choosing. |
| `DATETIME(3)` | `timestamp(3)` or `timestamptz(3)` based on current UTC assumptions; convert existing values explicitly and test DST/display behavior. |
| `UNSIGNED` | Signed integer types with `CHECK (column >= 0)` and width/range validation. |
| `ON UPDATE CURRENT_TIMESTAMP` | Explicit application updates or database triggers; ensure all update code paths preserve current semantics. |
| `INSERT IGNORE` / duplicate-key update | `INSERT ... ON CONFLICT DO NOTHING` / `ON CONFLICT (...) DO UPDATE`; verify conflict targets and behavior. |
| `INFORMATION_SCHEMA`/`DATABASE()` | Versioned migration state and PostgreSQL catalogs only when introspection is necessary. |
| `?`, tuple return values | PostgreSQL driver placeholders (`$1...`) and explicit result/row-count adaptation. |
| MySQL JSON functions and casts | PostgreSQL `jsonb` operators/functions; confirm equivalent behavior for arrays, strings, missing keys, and nulls. |

The list is based on source search and schema review; the query surface is spread across route SQL, so a migration must additionally compile and behavior-test every query, not rely on a token replacement pass.

## 4. Authentication, Roles, and Administration

- Better Auth email/password is enabled; self-sign-up is disabled. Password length is 12–128 characters, session lifetime is seven days with daily refresh, password reset revokes sessions, and production cookies are secure. The admin plugin assigns system roles (`admin`/`user`); the Next.js instance has database-backed rate limits.
- The Next.js and Express Better Auth configurations share `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, and a database. Express calls Better Auth session lookup to authenticate ATS requests.
- System admins bypass module role checks. Other users receive one custom ATS access role with per-module actions (`view`, `create`, `edit`, `delete`, or `manage` where supported). Recruiter is seeded as the default role for non-admin users. Admin UI manages user accounts; role management endpoints are admin-only. H1B data/reveal, form-config management, and master-data management have additional admin restrictions.
- `src/lib/demo-auth.ts` provides a separate development-only HMAC cookie flow when enabled; it is not the production auth provider and is not database-backed.
- Password hash, Better Auth table compatibility, session token format, user ID shape, rate-limit storage, and migration/export support were not verified against any production data. Do not promise password or session continuity until those exact formats and the chosen Gen 3 auth integration are tested. A safe contingency is to preserve user identities and force password reset/re-authentication at cutover while retaining an approved recovery path.
- `BETTER_AUTH_SECRET` also derives encryption keys for H1B personal fields and stored SMTP credentials. Rotating it without a versioned decrypt/re-encrypt process risks making existing sensitive ciphertext unreadable. Preserve/version this key material and test decryptability before a cutover or rotation.

## 5. Uploads, Email, and Other Integrations

- Uploads use Multer disk storage, maximum 10 MiB and one file, with PDF/DOC/DOCX/JPEG/PNG MIME and signature checks. `ats_uploads` stores metadata and a stored filename; profile/document JSON fields refer to upload metadata. Resume parsing is performed locally with PDF/DOCX/DOC parsers. No S3 client or Amplify Storage integration is present.
- `/uploads/:id` download and delete currently check login and H1B restrictions but do not verify that a non-admin user owns the ordinary upload. Resume parsing does verify uploader-or-admin. Establish the intended object authorization policy before mapping API access to S3 permissions; do not accidentally broaden access using public objects or shared bucket credentials.
- Email delivery uses Nodemailer SMTP for password setup/reset and related administrative workflows. SMTP can be configured from env or encrypted database settings. No calendar-provider or external ATS/CRM integration was found in the repository review; interview records store meeting URLs and invitation fields but do not implement a calendar integration.
- No production object inventory, upload volume, SMTP provider configuration, or external provider credentials were available for inspection.

## 6. Environment Variables

Names found in `.env.example` or referenced in source/configuration (values intentionally omitted):

| Variable | Use |
|---|---|
| `BETTER_AUTH_URL` | Auth base/public origin and trusted origin. |
| `BETTER_AUTH_SECRET` | Better Auth signing/crypto secret; also key derivation input for H1B and SMTP ciphertext. |
| `DATABASE_URL` | MySQL connection in frontend and backend pools. |
| `DATABASE_SSL` | Enables TLS for current MySQL driver. |
| `API_URL` | Next.js rewrite destination for Express health and ATS API. |
| `API_PORT` | Express listening port. |
| `CORS_ORIGINS` | Allowed browser origins for Express. |
| `UPLOAD_DIR` | Local upload directory. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `EMAIL_FROM` | SMTP mail transport; these may be supplemented by admin DB settings. |
| `DEMO_LOGIN_ENABLED`, `DEMO_LOGIN_EMAIL`, `DEMO_LOGIN_PASSWORD`, `DEMO_SESSION_SECRET` | Development-only demo access. |
| `NODE_ENV` | Environment-specific auth cookie/origin/demo behavior and production headers. |

No values/secrets should be committed or emitted in logs. Target AWS resource identifiers/URLs and AWS-specific backend configuration are not yet defined. Preview and production must have separate database, bucket/object namespace, auth secrets/configuration, and mail settings unless a reviewed requirement says otherwise.

## 7. Compatibility And Impact Assessment

| Component | Assessment | Required decision/evidence |
|---|---|---|
| Next.js frontend on Amplify | A Gen 3 adapter build config already exists. AWS documents support for Next.js 15.5.15+, with 16.2+ recommended; this repo uses 16.5.3. | Version is within the documented range. Confirm the current app's server features/configuration with a local and preview build before production. |
| Express API on Gen 3 server runtime | The current Express process is not deployed by `amplify.jsonc`. Gen 3 documents app server code such as Next.js route handlers, and AWS Lambda for scheduled, event-driven, or longer-running jobs. | Preserve `/api/ats/*` contracts by moving the Express route behavior into Next.js route handlers (or an explicitly selected Lambda for suitable workloads). Do not assume Gen 3 starts `backend/app.js`. Test uploads, downloads, timeouts, and pool lifecycle in the target runtime. |
| PostgreSQL 17 | AWS documents that the managed backend database runs PostgreSQL 17. | The engine version is confirmed in current docs. Still confirm regional/account availability, capacity and sleep behavior, backup/PITR settings, connection method, and preview isolation for the target app. |
| Better Auth | AWS documents Amplify-managed Better Auth connected to its managed PostgreSQL database and Data API. The repo currently runs its own Better Auth instances against MySQL. | Adopt the managed auth contract and client/server APIs; preserve existing users/passwords only after verifying a supported import path and hash compatibility. Rebuild the custom admin and ATS role model in app-owned tables and authorization code; do not assume the managed service's roles equal the current admin plugin. |
| S3 integration | Existing bytes are local files and metadata is API-mediated. Gen 3's integration grants server code broad bucket object operations; AWS documents presigned URLs gated by an RLS-checked file row. | Define private bucket access, short-lived signed upload/download, key format, object lifecycle/versioning, content validation, ownership authorization, and metadata transaction/cleanup. Do not expose broad bucket access to browser code. |
| Secrets / email | SMTP configuration and encryption are keyed from env/database values. | Move secrets into managed secret storage, preserve encryption-key continuity, and test password-reset/admin-invite delivery. |
| Preview/production | `amplify.jsonc` has empty environment blocks; no env separation is implemented here. | Provision isolated preview resources and seed non-production data; production release requires backup, migration rehearsal, functional sign-off, and rollback plan. |

**Amplify documentation check:** current AWS Gen 3 docs confirm a managed PostgreSQL 17 database, managed Better Auth, SQL migrations with PostgreSQL RLS, isolated `preview` and `production` backend branches, and Next.js route handlers as app server code. They document the S3 integration as server-side access, with user access enforced by checking an RLS-protected metadata row before issuing a presigned URL. They do not say that the existing standalone Express process is started by the Gen 3 adapter. The project's current Next.js version meets the documented support range, subject to preview validation.

Relevant platform details checked: [Gen 3 backend](https://docs.aws.amazon.com/amplify/latest/userguide/deploy-backend.html), [PostgreSQL database](https://docs.aws.amazon.com/amplify/latest/userguide/backend-database.html), [SQL migrations](https://docs.aws.amazon.com/amplify/latest/userguide/backend-data.html), [Better Auth settings](https://docs.aws.amazon.com/amplify/latest/userguide/backend-auth-config.html), [RLS policies](https://docs.aws.amazon.com/amplify/latest/userguide/backend-rls.html), [server-side logic](https://docs.aws.amazon.com/amplify/latest/userguide/backend-server-logic.html), [Next.js support](https://docs.aws.amazon.com/amplify/latest/userguide/ssr-amplify-support.html), and [S3 integration](https://docs.aws.amazon.com/amplify/latest/userguide/integrations-amazon-s3.html).

## 8. MySQL-to-PostgreSQL Migration Plan

1. **Establish source-of-truth and recovery.** Identify the actual production database and all environments without printing credentials. Obtain a verified, restorable backup and record backup timestamp, encryption, retention, and restore test. Inventory table counts, sizes, orphan rows, invalid UUID-like values, enum values, JSON validity/shapes, duplicate keys, time zones, and all stored upload references. Do not infer emptiness from local files.
2. **Prove the target platform.** Gen 3 documentation confirms PostgreSQL 17, managed Better Auth, and app route-handler server code. In an isolated local backend and then preview environment, confirm region/account availability, networking, TLS, secrets, backup/PITR, connection pooling, API route behavior, S3 authorization, and Next.js 16 compatibility. Record the chosen access path and capacity/cost constraints before production changes.
3. **Design versioned PostgreSQL migrations.** Translate all 32 ATS tables plus auth-owned tables, constraints, indexes, and seeds. Decide ID types and time semantics. Keep the existing table/API concepts unless a reviewed redesign is necessary. Build forward-only migrations, explicit seed conflict rules, rollback/recovery procedures, and a schema-version ledger. Validate an empty schema and an upgrade from a production-shaped snapshot.
4. **Build a repeatable data/file transfer.** Export a consistent MySQL snapshot; transform types without dropping IDs or JSON fields; load parent tables before children; preserve nulls, UTC timestamps, encrypted payloads, and unique values; then validate row counts, checksums/key aggregates, FK consistency, and per-module samples. Copy files to private S3 objects and verify every DB reference resolves. Keep source data unchanged throughout rehearsal.
5. **Convert the server data/auth layer.** Replace `mysql2` pools and all dialect-specific SQL/result handling with PostgreSQL-compatible access. Preserve transaction boundaries in create/update/delete workflows. Migrate users only through a supported managed Better Auth import path; preserve IDs and passwords only after hash compatibility is proven, and otherwise force a controlled reset/re-authentication. Rebuild system-admin and custom ATS roles in app-owned tables. Keep all existing API route contracts and module rules in trusted Next.js route handlers. Until RLS policies for the current cross-record, module/action permissions are proven, do not grant browser clients direct access to ATS tables; only the trusted server layer should perform authorized operations. Never rely solely on UI checks or broad bucket access.
6. **Move file and secret operations.** Replace local disk upload/download/delete with private S3 operations and authenticated, short-lived access. Preserve MIME/signature checks, 10 MiB limit, resume parsing, H1B restrictions, uploader ownership policy, cleanup semantics, and download filenames. Move passwords/keys to managed secret storage and preserve access to existing H1B/SMTP ciphertext.
7. **Deploy isolated preview and validate.** Deploy preview frontend, API runtime, PostgreSQL, auth, S3, and SMTP configuration with synthetic/scrubbed data. Run all tests in Section 10, API contract checks, load/connection tests, production-like error handling, and restore/rollback drills. No production writes or migration are part of preview validation.
8. **Production cutover only after sign-off.** Freeze writes or use a specifically designed change-capture strategy; take and verify a fresh backup; apply reviewed PostgreSQL migrations; transfer and reconcile all rows/files; switch server-side endpoints/secrets; smoke-test critical workflows; monitor logs/metrics. If any reconciliation or critical test fails, route traffic back to the untouched source and restore from the verified plan. Retain the source database/read-only snapshot for an agreed rollback period.

### Data migration notes

- Preserve primary keys and business references; verify all parent-child FK counts before enabling constraints if load order requires deferred validation.
- Migrate auth and ATS access roles as a coordinated set so no user is orphaned and no user is unintentionally granted admin. Validate one-role-per-user behavior and default Recruiter seeding.
- PostgreSQL JSONB does not imply identical semantics to MySQL JSON functions. Test nested paths, arrays, string comparisons, missing keys, and SQL NULL versus JSON `null` in hotlists, upload pointers, activity, form configs, and H1B data.
- Do not re-encrypt H1B or SMTP ciphertext as a side effect of a database copy. First prove decryptability using the correct existing key; use an explicit versioned decrypt/re-encrypt procedure if key management changes.
- The source schema does not include auth-owned table definitions. Capture the exact Better Auth schema/version and all related tables from the actual source database before designing the complete migration.

## 9. Breaking Changes And Risks To Resolve Before Implementation

- **Database dialect:** every SQL route and migration requires a tested port; schema text cannot simply be run on PostgreSQL.
- **Auth and password continuity:** schema, password hash, session, user ID, admin role, and rate-limit compatibility are unknown until inspected against real source metadata/data. Users may need to re-authenticate; password resets may be needed if hashes cannot be preserved.
- **Runtime boundary:** Express is a separate long-running Node server today; Gen 3 frontend hosting does not automatically host that process. Lambda/runtime constraints may require adapting routing and upload/download behavior.
- **Persistent files:** switching from local disk to S3 changes storage lifecycle and access; missing/mismatched object migration would break resume, contract, offer, and H1B document links.
- **Cryptographic coupling:** changing `BETTER_AUTH_SECRET` can break authentication cookies and may make H1B/SMTP ciphertext undecryptable. Key rotation and auth cutover must be decoupled and explicitly staged.
- **Authorization:** preserve admin-only features and per-module CRUD rules. Resolve the existing ordinary upload owner-check gap before designing S3 permissions; do not silently change behavior without security review.
- **Timestamp/JSON/numeric semantics:** MySQL-specific defaults, unsigned ranges, JSON behavior, and UTC handling can produce subtle data or analytics regressions.
- **Operational limits:** Lambda/API payload limits, timeouts, connection exhaustion, and `pg` pool lifecycle must be measured for resume parsing and reports.
- **Data protection and rollback:** candidate contact data and H1B immigration/personal data are sensitive. Require backup/restore proof, least privilege, encryption, audit/log redaction, and a tested rollback before production changes.
- **Unknown deployed state:** source cannot show actual production database contents, external API URL, Amplify app configuration, AWS resources, DNS/domain, certificates, logs, or backup policies.

## 10. Phase 5 Test Matrix To Carry Into The Migration

No migration tests were run as part of this source-only audit. The repo has Node's built-in test runner (`npm test`) and existing tests for form rules, H1B crypto, resume parsing, authentication middleware, hotlists, H1B, interviews, offers, records, requirements, and submissions. Preserve and run these after conversion, then add PostgreSQL-backed integration coverage.

Required acceptance scenarios:

- Login/logout, password reset/setup email, session expiry/refresh, unauthorized API calls, and rate limiting.
- Registration policy (self-registration remains disabled), admin user creation, role assignment, and admin dashboard access.
- Recruiter module access for view/create/edit/delete/manage boundaries; H1B view/reveal restrictions; admin-only role, form-config, and master-data operations.
- CRUD and transaction behavior for companies, candidates, requirements, submissions, interviews, offers, placements, bench, hotlists, records/activity, and custom form fields.
- Reports/analytics against PostgreSQL data with numeric, date, and timezone edge cases.
- Upload validation, S3 object round-trip, resume parsing, download headers, deletion/cleanup, private access, and H1B document confidentiality.
- PostgreSQL migration verification for all table counts, FK/unique/index constraints, JSON values, existing IDs, auth users/roles, H1B/SMTP decryption, and database CRUD.
- API contract and authorization tests across preview runtime, including health, body limits, error mapping, and production-safe logs.
- Backup restore, preview/production isolation, connection pooling under concurrency, and cutover rollback rehearsal.

## 11. Phase Status And Review Gate

Phase 1 repository audit and Phase 2 migration planning are documented here. Phase 3 has started only at the repository configuration layer: `amplify.jsonc` now declares managed Better Auth with the current app's self-sign-up, password-length, and session-duration policy. The running app still uses its existing self-hosted Better Auth implementation until the frontend and API are migrated.

No Gen 3 backend was initialized or deployed; no PostgreSQL migration, S3 integration, environment secret, API port, or production resource was created. The local Amplify CLI and Docker/Finch prerequisites were not available in the workspace checks, so the Gen 3 config has not been validated with `aws amplifygen3 local run`. The shell check to inspect all local tools was skipped, and no AWS credentials or account were used. Before deploying or changing data, review and approve:

1. Target region/account availability, capacity/pricing, local and preview runtime validation, and Gen 3 route-handler/data-access architecture.
2. Production data inventory and a verified restorable backup; no assumption that the source is empty.
3. Auth/password/session continuity decision, administrator bootstrapping, and encryption-key handling.
4. API authorization design and proof that every current endpoint remains contract-compatible.
5. PostgreSQL schema/type/time/JSON mapping, versioned migration testing, S3 authorization, and production cutover/rollback plan.

## Source References

- Project dependencies/scripts: `package.json`, `backend/package.json`
- Amplify/Next config: `amplify.jsonc`, `next.config.ts`
- API startup and routes: `backend/app.js`, `backend/routes/*.js`, `src/lib/ats-api.ts`
- Database schema/migrations/transactions: `backend/db/schema.sql`, `backend/scripts/migrate.js`, `backend/db/transactions.js`
- Database pools and auth: `backend/config/db.js`, `src/lib/database.ts`, `backend/auth.js`, `src/lib/auth.ts`, `backend/middleware/require-auth.js`
- Uploads/email/crypto: `backend/routes/uploads.js`, `backend/lib/resume-parser.js`, `src/lib/email.ts`, `src/lib/smtp-settings.ts`, `backend/lib/h1b-crypto.js`
- Environment template and existing deployment note: `.env.example`, `docs/aws-amplify-production.md`
- AWS references checked: [Amplify Gen 3 overview](https://docs.aws.amazon.com/amplify/latest/userguide/welcome.html), [Amplify backend authentication docs](https://docs.amplify.aws/react/build-a-backend/auth/), [Amplify Storage docs](https://docs.amplify.aws/react/build-a-backend/storage/)

**Files changed:** `amplify.jsonc` adds the Gen 3 managed Better Auth policy; this report records the audit, migration plan, and current Phase 3 boundary. No AWS resource, database, or production file/data was changed.