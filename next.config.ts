import type { NextConfig } from "next";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, "");

const nextConfig: NextConfig = {
  // Serve public Storage objects from our own domain (/media/...) so phones in
  // mainland China never have to reach *.supabase.co directly.
  async rewrites() {
    if (!supabaseUrl) return [];
    return [
      {
        source: "/media/:bucket(avatars|trip-media)/:path*",
        destination: `${supabaseUrl}/storage/v1/object/public/:bucket/:path*`,
      },
    ];
  },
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
      // Uploaded files get a fresh random name and are never overwritten.
      {
        source: "/media/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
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
