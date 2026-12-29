import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  cacheComponents: true,
  partialPrefetching: true,
  env: {
    AMPLIFY_BACKEND_URL: process.env.AMPLIFY_BACKEND_URL ?? "",
    AMPLIFY_BACKEND_PUBLISHABLE_KEY: process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY ?? "",
  },
  async rewrites() {
    // By default, Next.js App Router handles /api/health and /api/ats/* directly
    // (AWS Amplify Gen 3 compatible). Set API_URL only if proxying to a separate Express host.
    const apiUrl = process.env.API_URL?.trim() ?? "";
    if (!apiUrl) return { beforeFiles: [], afterFiles: [], fallback: [] };

    return {
      beforeFiles: [
        {
          source: "/api/health",
          destination: `${apiUrl}/api/health`,
        },
        {
          source: "/api/ats/:path*",
          destination: `${apiUrl}/api/ats/:path*`,
        },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
  async headers() {
    const securityHeaders = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Referrer-Policy", value: "no-referrer" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
    ];

    if (process.env.NODE_ENV === "production") {
      securityHeaders.push({ key: "Strict-Transport-Security", value: "max-age=31536000" });
    }

    return [{ source: "/:path*", headers: securityHeaders }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
