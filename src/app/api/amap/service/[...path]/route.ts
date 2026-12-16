import { NextResponse, type NextRequest } from "next/server";
import { mapPublicEnv } from "@/lib/env";
import { validateAmapProxyPath } from "@/lib/maps/amap-server";
import { mapServerEnv } from "@/lib/maps/env.server";

const AMAP_UPSTREAM = "https://restapi.amap.com";

async function proxyToAmap(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  const { path } = await context.params;
  const safePath = validateAmapProxyPath(path);
  if (!safePath) {
    return NextResponse.json({ error: "invalid_path" }, { status: 400 });
  }

  const { amapJsSecurityCode } = mapServerEnv();
  const { amapJsKey } = mapPublicEnv();
  if (!amapJsSecurityCode) {
    return NextResponse.json({ error: "amap_security_not_configured" }, { status: 503 });
  }

  const incomingKey = request.nextUrl.searchParams.get("key");
  if (amapJsKey && incomingKey && incomingKey !== amapJsKey) {
    return NextResponse.json({ error: "forbidden_key" }, { status: 403 });
  }

  const upstreamUrl = new URL(`/${safePath}`, AMAP_UPSTREAM);
  request.nextUrl.searchParams.forEach((value, key) => {
    if (key.toLowerCase() !== "jscode") {
      upstreamUrl.searchParams.append(key, value);
    }
  });
  upstreamUrl.searchParams.set("jscode", amapJsSecurityCode);

  const method = request.method;
  let body: ArrayBuffer | undefined;
  if (method === "POST") {
    body = await request.arrayBuffer();
  }

  try {
    const upstream = await fetch(upstreamUrl, {
      method,
      headers: method === "POST" && request.headers.get("content-type")
        ? { "Content-Type": request.headers.get("content-type")! }
        : undefined,
      body,
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });

    const payload = await upstream.arrayBuffer();
    const contentType = upstream.headers.get("content-type") ?? "application/json; charset=utf-8";

    return new NextResponse(payload, {
      status: upstream.status,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "upstream_unavailable" },
      { status: 502, headers: { "Cache-Control": "private, no-store" } },
    );
  }
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  return proxyToAmap(request, context);
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  return proxyToAmap(request, context);
}
