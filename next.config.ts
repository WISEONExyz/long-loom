import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // native PNG renderer: load from node_modules at runtime instead of bundling
  serverExternalPackages: ["@resvg/resvg-js"],
  // ship the bundled fonts with every API route that renders PNGs
  outputFileTracingIncludes: { "/api/**": ["./fonts/**"] },
  // which build this is: the installed app compares it with /api/version to offer a refresh
  env: { NEXT_PUBLIC_BUILD_ID: process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.VERCEL_DEPLOYMENT_ID ?? "dev" },
  // the service worker must never be served from a cache, or installed apps keep an old one
  async headers() {
    return [
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }, { key: "Service-Worker-Allowed", value: "/" }] },
      { source: "/manifest.webmanifest", headers: [{ key: "Cache-Control", value: "no-cache" }] },
    ];
  },
  // Old reading links (/oracle/<token>, shared before Base) → the canonical /oracle/<chain>/<token>.
  // A real HTTP redirect, so link-preview crawlers follow it. 0x… is Base; anything else is read as Solana,
  // whose page explains a bad address as it always did. Not permanent while the routes are new.
  async redirects() {
    return [
      { source: "/oracle/:token(0x[a-fA-F0-9]{40})", destination: "/oracle/base/:token", permanent: false },
      { source: "/oracle/:token", destination: "/oracle/solana/:token", permanent: false },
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
