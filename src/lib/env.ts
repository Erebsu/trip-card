/**
 * Environment access. Values are read lazily (never at module load) so that
 * `next build` works without secrets and a missing variable fails loudly at
 * the point of use instead of silently producing a broken client.
 */

function required(name: string, value: string | undefined): string {
  if (!value) {
    throw new Error(
      `Missing environment variable ${name}. Copy .env.example to .env.local and fill it in.`,
    );
  }
  return value;
}

/** Safe to expose to the browser (NEXT_PUBLIC_*). */
export function publicEnv() {
  return {
    supabaseUrl: required("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL),
    supabaseKey: required(
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    ),
    siteUrl: required("NEXT_PUBLIC_SITE_URL", process.env.NEXT_PUBLIC_SITE_URL).replace(/\/+$/, ""),
  };
}

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
}

/** Public map configuration safe for the browser. Keys are optional so builds work without them. */
export function mapPublicEnv() {
  return {
    amapJsKey: process.env.NEXT_PUBLIC_AMAP_JS_KEY?.trim() || null,
    mapStyleUrl: process.env.NEXT_PUBLIC_MAP_STYLE_URL?.trim() || null,
  };
}
