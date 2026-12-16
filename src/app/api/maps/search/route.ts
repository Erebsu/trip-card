import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { MAP_REGIONS } from "@/lib/maps/coords";
import { getPlaceSearchProvider } from "@/lib/maps/providers.server";
import { createClient } from "@/lib/supabase/server";

const querySchema = z.object({
  q: z.string().trim().min(1, "请输入搜索关键词").max(80, "关键词最多 80 字"),
  city: z
    .string()
    .trim()
    .max(40, "城市名称过长")
    .optional()
    .transform((v) => (v ? v : undefined)),
  region: z.enum(MAP_REGIONS).default("cn"),
});

/**
 * Authenticated server-side place search. Keeps AMAP_WEB_SERVICE_KEY off the
 * browser and prevents anonymous traffic from consuming the deployer's quota.
 */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) {
    return NextResponse.json(
      { error: "请先登录再搜索地点。" },
      { status: 401, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  const parsed = querySchema.safeParse({
    q: request.nextUrl.searchParams.get("q") ?? "",
    city: request.nextUrl.searchParams.get("city") ?? undefined,
    region: request.nextUrl.searchParams.get("region") ?? "cn",
  });
  if (!parsed.success) {
    const issue = parsed.error.issues[0]?.message ?? "搜索参数不正确";
    return NextResponse.json(
      { error: issue },
      { status: 400, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  const provider = getPlaceSearchProvider(parsed.data.region);
  if (!provider) {
    return NextResponse.json(
      {
        configured: false,
        provider: null,
        results: [],
        message:
          parsed.data.region === "cn"
            ? "站点尚未配置高德 Web 服务 Key，暂无法搜索，可先手动输入坐标添加。"
            : "海外地点搜索服务尚未配置，可先手动输入 WGS84 坐标添加。",
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  }

  try {
    const results = await provider.search(parsed.data.q, {
      city: parsed.data.city,
      limit: 8,
    });
    return NextResponse.json(
      { configured: true, provider: provider.id, results },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return NextResponse.json(
      { error: "地点搜索服务暂时不可用，请稍后再试或手动输入坐标。" },
      { status: 502, headers: { "Cache-Control": "private, no-store" } },
    );
  }
}
