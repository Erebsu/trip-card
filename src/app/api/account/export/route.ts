import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** Downloads the caller's data as JSON. RLS decides what is included. */
export async function GET() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { data, error } = await supabase.rpc("export_my_data");
  if (error) return NextResponse.json({ error: "export_failed" }, { status: 500 });

  const date = new Date().toISOString().slice(0, 10);
  return new NextResponse(JSON.stringify({ email: auth.user.email, ...data }, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="trip-card-export-${date}.json"`,
      "Cache-Control": "private, no-store",
    },
  });
}
