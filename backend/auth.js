export async function createAuth(pool) {
  const { betterAuth } = await import("better-auth");
  const { admin } = await import("better-auth/plugins");

  const secret = process.env.BETTER_AUTH_SECRET;
  const baseURL = process.env.BETTER_AUTH_URL;
  if (!secret || secret.length < 32 || !baseURL) {
    throw new Error("Set BETTER_AUTH_SECRET (32+ characters) and BETTER_AUTH_URL in .env before starting the API.");
  }

  const devTrustedOrigins = process.env.NODE_ENV !== "production"
    ? ["http://localhost:3000", "http://127.0.0.1:3000"]
    : [];

  return betterAuth({
    appName: "StaffFlow ATS",
    baseURL,
    basePath: "/api/auth",
    secret,
    database: pool,
    trustedOrigins: [...new Set([baseURL, ...devTrustedOrigins])],
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
      revokeSessionsOnPasswordReset: true,
    },
    session: {
      expiresIn: 60 * 60 * 24 * 7,
      updateAge: 60 * 60 * 24,
    },
    advanced: {
      useSecureCookies: process.env.NODE_ENV === "production",
    },
    plugins: [admin({ defaultRole: "user", adminRoles: ["admin"] })],
  });
}
