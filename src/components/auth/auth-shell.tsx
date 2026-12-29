import Link from "next/link";

export function AuthShell({
  title,
  description,
  children,
  wide = false,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <div className="auth-page">
      <aside className="auth-hero">
        <Link className="auth-brand" href="/login"><span className="brand-mark"><span /><span /><span /></span><span>StaffFlow<span>ATS</span></span></Link>
        <div className="auth-hero-copy"><span className="auth-hero-kicker">RECRUITING WORKSPACE</span><h2>Every hire starts with a better connection.</h2><p>Bring your team, talent pipeline, and staffing operations together in one organized workspace.</p></div>
        <span className="auth-hero-footer">StaffFlow ATS · Secure team access</span>
      </aside>
      <main className="auth-main">
        <section className={`auth-card ${wide ? "auth-card-wide" : ""}`}>
          <div className="auth-card-brand"><span className="brand-mark"><span /><span /><span /></span><span>StaffFlow<span>ATS</span></span></div>
          <div className="auth-heading"><h1>{title}</h1><p>{description}</p></div>
          {children}
          <p className="auth-security-note">Your account is managed by your workspace administrator.</p>
        </section>
      </main>
    </div>
  );
}

export function AuthConfigurationNotice({ databaseUnavailable = false }: { databaseUnavailable?: boolean }) {
  return (
    <AuthShell
      title={databaseUnavailable ? "Database is not running" : "Workspace setup required"}
      description={databaseUnavailable
        ? "Could not connect to PostgreSQL at the configured DATABASE_URL."
        : "Finish the server configuration before signing in."}
    >
      <div className="auth-form-error" role="alert">
        {databaseUnavailable ? (
          process.env.NODE_ENV === "production" ? (
            <>
              <p>The production server could not connect to the configured PostgreSQL database.</p>
              <ol>
                <li>Confirm <code>DATABASE_URL</code> uses <code>postgres://</code> or <code>postgresql://</code> with the production host, port, database, and URL-encoded credentials.</li>
                <li>Confirm the database allows connections from the Amplify compute runtime and that VPC/network rules are correct.</li>
                <li>Set <code>DATABASE_SSL=true</code> if the database requires TLS.</li>
                <li>Check Amplify runtime logs and verify that the auth and ATS PostgreSQL migrations have been applied.</li>
              </ol>
            </>
          ) : (
            <>
              <p>The app is configured for PostgreSQL, but the database server refused the connection.</p>
              <ol>
                <li>Start your PostgreSQL 17 server.</li>
                <li>Ensure the schema is migrated: <code>npm run auth:migrate &amp;&amp; npm run db:migrate</code>.</li>
                <li>Refresh this page to sign in, or enable demo mode in <code>.env</code> for database-free previewing.</li>
              </ol>
            </>
          )
        ) : (
          <>
            <p>This setup guard appears because the app has no usable PostgreSQL connection or authentication configuration. It cannot be bypassed safely; credentials must be configured on the server, not committed to Git.</p>
            {process.env.NODE_ENV === "production" ? (
              <>
                <p>For AWS Amplify Gen 3, add these values to the production environment and redeploy:</p>
                <ul>
                  <li><code>DATABASE_URL</code>: the production PostgreSQL 17 connection string (<code>postgres://...</code>) reachable from Amplify.</li>
                  <li><code>DATABASE_SSL</code>: set to <code>true</code> when the database requires TLS.</li>
                  <li><code>BETTER_AUTH_SECRET</code>: a unique secret of at least 32 characters (keep the existing value if migrating encrypted H1B/SMTP data).</li>
                  <li><code>BETTER_AUTH_URL</code>: <code>https://ats-recuter-management-system.amplify.app</code>.</li>
                  <li><code>S3_BUCKET</code> &amp; <code>S3_REGION</code>: private Amazon S3 bucket for durable file uploads.</li>
                </ul>
                <p>Do not use <code>localhost</code> for the production database. The ATS API runs directly inside Next.js App Router (no separate <code>API_URL</code> is needed). Apply the database migrations and create the first administrator before signing in.</p>
              </>
            ) : (
              <>
                <ol>
                  <li>Copy <code>.env.example</code> to <code>.env</code> in the project root.</li>
                  <li>Start PostgreSQL 17 and create the <code>staffflow_ats</code> database.</li>
                  <li>Set <code>DATABASE_URL</code> to your <code>postgres://</code> host, database, username, and password.</li>
                  <li>Set <code>BETTER_AUTH_SECRET</code> to a unique random value of at least 32 characters (generate one with <code>openssl rand -base64 32</code>).</li>
                  <li>Keep <code>BETTER_AUTH_URL=http://localhost:3000</code> for local development.</li>
                  <li>Configure SMTP in Workspace Settings before sending password setup or reset emails.</li>
                </ol>
                <p>Create the tables and first admin from the project root:</p>
                <p><code>npm run auth:migrate</code><br /><code>npm run db:migrate</code><br /><code>npm run auth:create-admin -- --email admin@example.com --name &quot;Workspace Admin&quot; --role admin</code></p>
                <p>Start the app with <code>npm run dev</code> (API routes are built in). Full steps are in the README.</p>
              </>
            )}
          </>
        )}
      </div>
    </AuthShell>
  );
}
