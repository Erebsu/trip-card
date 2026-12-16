import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Standalone output for the Docker image (phase 7).
  output: "standalone",
  // LAN testing with `next dev`: allow e.g. DEV_ALLOWED_ORIGINS=192.168.1.20
  allowedDevOrigins: process.env.DEV_ALLOWED_ORIGINS?.split(",").map((s) => s.trim()).filter(Boolean),
  async headers() {
    const bearerHeaders = [
      { key: "Referrer-Policy", value: "no-referrer" },
      { key: "X-Robots-Tag", value: "noindex, nofollow" },
      { key: "Cache-Control", value: "private, no-store" },
    ];
    return [
      // NFC card, share, and invitation URLs carry bearer tokens: never leak
      // via Referer, never index, never store in a shared cache.
      { source: "/c/:token", headers: bearerHeaders },
      { source: "/s/:token", headers: bearerHeaders },
      { source: "/invite/:token", headers: bearerHeaders },
    ];
  },
  experimental: {
    serverActions: {
      // Avatar (2 MB) and trip photo (5 MB) uploads go through Server Actions.
      bodySizeLimit: "8mb",
    },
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
