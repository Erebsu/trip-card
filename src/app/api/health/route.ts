import { NextResponse } from "next/server";

/** Lightweight liveness probe for Docker HEALTHCHECK and reverse proxies. */
export async function GET() {
  return NextResponse.json(
    { ok: true, service: "trip-card" },
    { headers: { "Cache-Control": "no-store" } },
  );
}
