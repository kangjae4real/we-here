import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  reactCompiler: true,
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
