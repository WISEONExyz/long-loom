import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // native PNG renderer: load from node_modules at runtime instead of bundling
  serverExternalPackages: ["@resvg/resvg-js"],
  // ship the bundled fonts with every API route that renders PNGs
  outputFileTracingIncludes: { "/api/**": ["./fonts/**"] },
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
