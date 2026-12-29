import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  cacheComponents: true,
  partialPrefetching: true,
  async rewrites() {
    // Local development keeps the existing Express service default. Production
    // must use a real, separately deployed API URL; localhost is the Next.js
    // compute container and will otherwise fail with a misleading 500.
    const apiUrl = process.env.API_URL ?? (process.env.NODE_ENV === "production" ? "" : "http://localhost:4000");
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
