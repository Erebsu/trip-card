import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { AmapGeocodingProvider } from "@/lib/maps/amap-server";
import { mapServerEnv } from "@/lib/maps/env.server";
import { createClient } from "@/lib/supabase/server";

const NO_STORE = { "Cache-Control": "private, no-store" };
const q = z.string().trim().min(1).max(40);

/**
 * Destination suggestions for the trip form ("杭" -> 杭州市 …).
 * Signed-in only, so anonymous traffic can't spend the AMap quota.
 */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ suggestions: [] }, { status: 401, headers: NO_STORE });

  const parsed = q.safeParse(request.nextUrl.searchParams.get("q") ?? "");
  const { amapWebServiceKey } = mapServerEnv();
  if (!parsed.success || !amapWebServiceKey) {
    return NextResponse.json({ suggestions: [] }, { headers: NO_STORE });
  }

  try {
    const suggestions = await new AmapGeocodingProvider(amapWebServiceKey).suggestDestinations(parsed.data);
    return NextResponse.json({ suggestions }, { headers: NO_STORE });
  } catch {
    return NextResponse.json({ suggestions: [] }, { headers: NO_STORE });
  }
}
