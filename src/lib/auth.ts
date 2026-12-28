import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { admin } from "better-auth/plugins";
import { createPool } from "mysql2/promise";
import { sendTransactionalEmail } from "@/lib/email";

function databasePoolOptions() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    return {
      host: "127.0.0.1",
      user: "root",
      database: "staffflow_ats",
      timezone: "Z",
      waitForConnections: true,
      connectionLimit: 10,
    };
  }

  const connection = new URL(connectionString);
  if (connection.protocol !== "mysql:") {
    throw new Error("DATABASE_URL must use the mysql:// scheme.");
  }

  const database = decodeURIComponent(connection.pathname.slice(1));
  if (!database) {
    throw new Error("DATABASE_URL must include a database name.");
  }

  return {
    host: connection.hostname,
    port: connection.port ? Number(connection.port) : 3306,
    user: decodeURIComponent(connection.username),
    password: decodeURIComponent(connection.password),
    database,
    timezone: "Z",
    waitForConnections: true,
    connectionLimit: 10,
    ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: true } : undefined,
  };
}

const pool = createPool(databasePoolOptions());

const baseURL = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
const devTrustedOrigins = process.env.NODE_ENV !== "production"
  ? ["http://localhost:3000", "http://127.0.0.1:3000"]
  : [];

export const auth = betterAuth({
  appName: "StaffFlow ATS",
  baseURL,
  basePath: "/api/auth",
  secret: process.env.BETTER_AUTH_SECRET ?? "local-only-secret-configure-before-deployment",
  database: pool,
  trustedOrigins: [...new Set([baseURL, ...devTrustedOrigins])],
  emailAndPassword: {
    enabled: true,
    disableSignUp: true,
    minPasswordLength: 12,
    maxPasswordLength: 128,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      void sendTransactionalEmail({
        to: user.email,
        subject: "Set or reset your StaffFlow ATS password",
        text: `Use this one-time link to set or reset your password. It expires soon and can only be used once:\n\n${url}\n\nIf you did not request this, you can ignore this email.`,
      }).catch((error: unknown) => {
        console.error("StaffFlow password email delivery failed.", error instanceof Error ? error.name : "UnknownError");
      });
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
  },
  rateLimit: {
    enabled: true,
    storage: "database",
    window: 60,
    max: 100,
    customRules: {
      "/sign-in/email": { window: 60, max: 5 },
      "/request-password-reset": { window: 60 * 60, max: 5 },
    },
  },
  advanced: {
    useSecureCookies: process.env.NODE_ENV === "production",
  },
  plugins: [
    admin({ defaultRole: "user", adminRoles: ["admin"] }),
    nextCookies(),
  ] as const,
});
