import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { COORD_SYSTEMS, detectRegion, toCoordSystem } from "@/lib/maps/coords";
import { getGeocodingProvider } from "@/lib/maps/providers.server";
import { createClient } from "@/lib/supabase/server";

const querySchema = z.object({
  lng: z.coerce.number().refine((n) => Number.isFinite(n) && n >= -180 && n <= 180, "经度无效"),
  lat: z.coerce.number().refine((n) => Number.isFinite(n) && n >= -90 && n <= 90, "纬度无效"),
  coordSystem: z.enum(COORD_SYSTEMS).default("wgs84"),
});

/**
 * Authenticated reverse geocoding for GPS auto-locate and click-on-map pick.
 * Automatically converts WGS84 GPS coordinates to GCJ-02 for mainland China.
 */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) {
    return NextResponse.json(
      { error: "请先登录。" },
      { status: 401, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  const parsed = querySchema.safeParse({
    lng: request.nextUrl.searchParams.get("lng"),
    lat: request.nextUrl.searchParams.get("lat"),
    coordSystem: request.nextUrl.searchParams.get("coordSystem") ?? "wgs84",
  });
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "坐标参数不正确" },
      { status: 400, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  const { lng, lat, coordSystem } = parsed.data;
  const wgs = toCoordSystem({ lng, lat, coordSystem }, "wgs84");
  const region = detectRegion(wgs.lng, wgs.lat);
  const provider = getGeocodingProvider(region);

  if (!provider) {
    return NextResponse.json(
      {
        resolved: false,
        place: {
          name: "当前位置",
          address: null,
          lng: region === "cn" ? toCoordSystem({ lng, lat, coordSystem }, "gcj02").lng : wgs.lng,
          lat: region === "cn" ? toCoordSystem({ lng, lat, coordSystem }, "gcj02").lat : wgs.lat,
          coordSystem: region === "cn" ? "gcj02" : "wgs84",
          region,
          provider: "gps",
          providerPlaceId: null,
          category: null,
          city: null,
        },
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  }

  try {
    const geo = await provider.reverseGeocode({ lng, lat, coordSystem });
    if (!geo) {
      const target = region === "cn" ? toCoordSystem({ lng, lat, coordSystem }, "gcj02") : wgs;
      return NextResponse.json(
        {
          resolved: false,
          place: {
            name: "已选位置",
            address: null,
            lng: target.lng,
            lat: target.lat,
            coordSystem: region === "cn" ? "gcj02" : "wgs84",
            region,
            provider: provider.id,
            providerPlaceId: null,
            category: null,
            city: null,
          },
        },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    }

    return NextResponse.json(
      {
        resolved: true,
        place: {
          name: geo.name ?? geo.formattedAddress,
          address: geo.formattedAddress,
          lng: geo.lng,
          lat: geo.lat,
          coordSystem: geo.coordSystem,
          region: geo.region,
          provider: provider.id,
          providerPlaceId: geo.providerPlaceId,
          category: geo.category,
          city: geo.city,
        },
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return NextResponse.json(
      { error: "逆地理编码服务暂时不可用，请稍后再试。" },
      { status: 502, headers: { "Cache-Control": "private, no-store" } },
    );
  }
}
