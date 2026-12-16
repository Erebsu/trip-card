import "server-only";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { publicEnv } from "@/lib/env";

/**
 * Per-request Supabase client acting as the signed-in user (RLS applies).
 * Create a new one for every request; never share across requests.
 */
export async function createClient() {
  // Read cookies first: marks the caller as request-time (never prerendered).
  const cookieStore = await cookies();
  // supabase-js compares the session's expiry with Date.now(). During a
  // runtime prefetch (Partial Prefetching) cookies are available but the
  // clock is not, so wait for the real request; per-user data is never
  // part of a prefetch anyway.
  await connection();
  const { supabaseUrl, supabaseKey } = publicEnv();

  return createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          // Called from a Server Component, where cookies are read-only.
          // The proxy refreshes the session cookie on the next request.
        }
      },
    },
  });
}
