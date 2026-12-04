import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Docker: `.next/standalone` holds a minimal server.js plus only the traced node_modules.
  output: "standalone",
  cacheComponents: true,
  partialPrefetching: true,
  reactCompiler: true,
  experimental: {
    // The proxy drops a response after 30s of silence by default, the same as the api's
    // LLM_FIRST_TOKEN_TIMEOUT_MS, so a slow chat answer would be cut before the api's own error frame.
    proxyTimeout: 60_000,
  },
  // The browser only calls /api/v1/* on this origin, so the api needs no CORS.
  // Checked here rather than at the top so Storybook can load this file without API_URL.
  async rewrites() {
    const apiUrl = process.env.API_URL?.replace(/\/+$/, "");
    if (!apiUrl) {
      throw new Error(
        "API_URL is not set: cp apps/web/.env.example apps/web/.env",
      );
    }
    return [{ source: "/api/v1/:path*", destination: `${apiUrl}/:path*` }];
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
