import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { admin } from "better-auth/plugins";
import { sendTransactionalEmail } from "@/lib/email";
import { databasePool as pool } from "@/lib/database";

const baseURL = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
const devTrustedOrigins = process.env.NODE_ENV !== "production"
  ? ["http://localhost:3000", "http://127.0.0.1:3000"]
  : [];

function createNextAuth() {
  return betterAuth({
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
}

type BetterAuthInstance = ReturnType<typeof createNextAuth>;

const globalForAuth = globalThis as unknown as { __staffflowBetterAuth?: BetterAuthInstance };

export function getAuth(): BetterAuthInstance {
  if (!globalForAuth.__staffflowBetterAuth) {
    globalForAuth.__staffflowBetterAuth = createNextAuth();
  }
  return globalForAuth.__staffflowBetterAuth;
}

// Lazy proxy prevents Better Auth from initializing the PostgreSQL pool during
// module import (e.g., SSR cold start when DATABASE_URL is missing or misconfigured).
export const auth = new Proxy({} as BetterAuthInstance, {
  get(_target, prop) {
    const instance = getAuth();
    const value = Reflect.get(instance, prop, instance);
    return typeof value === "function" ? value.bind(instance) : value;
  },
});
