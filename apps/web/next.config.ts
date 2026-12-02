import path from "node:path";
import type { NextConfig } from "next";
import { withSerwist } from "@serwist/turbopack";

const apiOrigin = process.env.API_ORIGIN || "http://127.0.0.1:8080";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Docker/Coolify builds set NEXT_OUTPUT=standalone (apps/web/Dockerfile). Traced from the repo
  // root so the workspace package @sulong/contracts is included.
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  outputFileTracingRoot: path.join(__dirname, "../.."),
  poweredByHeader: false,
  devIndicators: false,
  transpilePackages: ["@sulong/contracts"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // The browser only ever talks to same-origin /api/*; Next proxies it to the Rust API.
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${apiOrigin}/api/:path*` }];
  },
  async headers() {
    // Dev keeps framing open so the 390 px screenshot harness can load pages in an iframe.
    if (process.env.NODE_ENV !== "production") return [];
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
        ],
      },
    ];
  },
};

export default withSerwist(nextConfig);
