# AWS Amplify production setup

The frontend is a Next.js server-rendered application. The ATS business API is a separate Express service, and both services use the same MySQL database and Better Auth session configuration. Amplify does not start `backend/app.js` as part of the Next.js app.

## 1. Keep using the existing Amplify app

The production URL is already deployed; do not create a second Amplify app. The live page currently shows the setup guard, so the deployed frontend is running but its production database/auth configuration is not usable. This repository includes `amplify.jsonc` for the newer Amplify app workflow. If the existing app is using that workflow, commit and push this file with the code changes to update the existing app. It builds Next.js with `@aws-amplifygen3/adapter-nextjs` and publishes `.amplify`.

The app will need a new build after code/config changes are pushed, but a frontend redeploy alone will not create the MySQL database or host `backend/app.js`.

Keep the Amplify build environment set to Node.js 20 or newer. Do not add a static export: the application needs server rendering, authentication, and API rewrites.

## 2. Provision MySQL and the Express API

Before enabling sign-in, provision a production MySQL database and deploy the `backend/` Express service to a Node.js host (for example, an AWS App Runner or ECS service). Configure database access, HTTPS, and durable upload storage for that service. The current upload implementation writes to `UPLOAD_DIR`; an ephemeral container filesystem is not durable across redeploys, so configure persistent storage or move uploads to object storage before relying on production resumes/documents.

The database must be reachable from both the Next.js compute runtime and the Express service. If it is private, configure the required VPC/network integration. Use TLS when required by the database provider.

## 3. Configure production variables

Add these values as server-side production variables/secrets in the Amplify app environment. Do not commit them to Git or expose them with a `NEXT_PUBLIC_` prefix.

| Variable | Required value |
| --- | --- |
| `DATABASE_URL` | `mysql://USER:PASSWORD@HOST:3306/staffflow_ats`; URL-encode special characters in the credentials. |
| `DATABASE_SSL` | `true` if the MySQL host requires TLS; otherwise `false`. |
| `BETTER_AUTH_SECRET` | A unique random secret of at least 32 characters. |
| `BETTER_AUTH_URL` | `https://ats-recuter-management-system.amplify.app` (the exact public origin, no path). |
| `API_URL` | The HTTPS origin of the deployed Express API, with no `/api` suffix. |

Set the corresponding values in the Express service too: `DATABASE_URL`, `DATABASE_SSL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `API_PORT`, and `UPLOAD_DIR`. The Better Auth secret and database must match on both services so API requests can validate the browser session cookie.

For the newer Amplify app workflow, variables are managed per environment in Amplify. Use the Amplify environment settings/CLI to store the values there; do not put secret values in `amplify.jsonc`. If this app is actually on legacy Amplify Hosting instead, use its environment settings and SSR build-spec mechanism instead of the Gen 3 config file.

## 4. Migrate and create the first administrator

Run these commands from a trusted machine or one-off deployment job that can reach the production database. Supply the same production database/auth variables securely; do not paste them into a committed file or CI log.

```bash
npm ci
npm run auth:migrate
npm run db:migrate
npm run auth:create-admin -- --email admin@yourcompany.com --name "Workspace Admin" --role admin
```

The admin command prompts for a password. Public sign-up is disabled; create other accounts from Manage Users after signing in.

## 5. Verify the deployment

After the frontend, API, and database are configured and deployed:

1. Open `https://ats-recuter-management-system.amplify.app/`; it should redirect to `/login` instead of showing the setup guard.
2. Open `/api/health`; it should return `{"status":"ok"}` from Express.
3. While signed out, `/api/ats/records?module=Candidates` should return an authentication response, not a `500`.
4. Sign in as the provisioned admin, verify the Candidates list, then create a test record and confirm it persists after refresh.
5. Configure SMTP in Workspace Settings and send a test email before inviting users or enabling password resets.

If the frontend still shows the setup guard, verify Amplify has all four database/auth variables above and redeploy. If health returns `503`, `API_URL` is missing. If health or ATS requests return `500`, check the API provider's logs, its MySQL connectivity, matching auth secret, and the `DATABASE_SSL` settings.

## Production limitations to resolve

- The Express service is not hosted by the Next.js/Amplify frontend build; it requires its own production host.
- File uploads currently use local disk and need persistent/object storage.
- Use database backups and test a restore before storing real candidate or immigration data.
- Rotate `BETTER_AUTH_SECRET` only with a planned migration: H1B identifiers are encrypted using key material derived from it.
