import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // native PNG renderer: load from node_modules at runtime instead of bundling
  serverExternalPackages: ["@resvg/resvg-js"],
  // ship the bundled fonts with every API route that renders PNGs
  // and the native Zcash reader with the BNB tip routes only (loaded at runtime, so the build can't see it)
  outputFileTracingIncludes: { "/api/**": ["./fonts/**"], "/api/bnb/**": ["./node_modules/@ledgerhq/**"] },
  // which build this is: the installed app compares it with /api/version to offer a refresh
  env: { NEXT_PUBLIC_BUILD_ID: process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.VERCEL_DEPLOYMENT_ID ?? "dev" },
  // the service worker must never be served from a cache, or installed apps keep an old one
  async headers() {
    return [
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }, { key: "Service-Worker-Allowed", value: "/" }] },
      { source: "/manifest.webmanifest", headers: [{ key: "Cache-Control", value: "no-cache" }] },
    ];
  },
  cacheComponents: true,
  partialPrefetching: true,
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
