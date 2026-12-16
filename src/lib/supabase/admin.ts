import "server-only";
import { createClient } from "@supabase/supabase-js";
import { publicEnv } from "@/lib/env";

/**
 * Privileged client using the secret (service role) key. BYPASSES RLS.
 * Only for operations the user cannot do through RLS, e.g. deleting their
 * own auth account. Always authorize the caller before using it.
 */
export function createAdminClient() {
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) throw new Error("Missing environment variable SUPABASE_SECRET_KEY.");
  return createClient(publicEnv().supabaseUrl, secret, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
