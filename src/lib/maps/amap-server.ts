import { toCoordSystem, type LngLat } from "./coords";
import { cityFromDistrict } from "./destination";
import type {
  GeocodeResult,
  GeocodingProvider,
  PlaceSearchOptions,
  PlaceSearchProvider,
  PlaceSearchResult,
  RouteRequest,
  RouteResult,
  RoutingProvider,
} from "./types";

const AMAP_REST_BASE = "https://restapi.amap.com";

/** AMap returns `[]` instead of `""` for missing string fields in JSON. */
function asText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function parseAmapLocation(raw: unknown): LngLat | null {
  const s = asText(raw);
  if (!s) return null;
  const parts = s.split(",");
  if (parts.length !== 2) return null;
  const lng = Number(parts[0]);
  const lat = Number(parts[1]);
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null;
  if (lng < -180 || lng > 180 || lat < -90 || lat > 90) return null;
  return { lng, lat };
}

type AmapPoiRaw = {
  id?: unknown;
  name?: unknown;
  type?: unknown;
  address?: unknown;
  location?: unknown;
  pname?: unknown;
  cityname?: unknown;
  adname?: unknown;
};

export function normalizeAmapPois(pois: unknown): PlaceSearchResult[] {
  if (!Array.isArray(pois)) return [];
  const results: PlaceSearchResult[] = [];
  for (const item of pois as AmapPoiRaw[]) {
    const name = asText(item?.name);
    const loc = parseAmapLocation(item?.location);
    if (!name || !loc) continue;

    const pname = asText(item?.pname);
    const cityname = asText(item?.cityname);
    const adname = asText(item?.adname);
    const street = asText(item?.address);

    // Build a readable address without duplicating municipality names (e.g. 北京市北京市).
    const prefixParts: string[] = [];
    if (pname) prefixParts.push(pname);
    if (cityname && cityname !== pname) prefixParts.push(cityname);
    if (adname && adname !== cityname) prefixParts.push(adname);
    const prefix = prefixParts.join("");
    const address = street
      ? street.startsWith(prefix) || !prefix
        ? street
        : `${prefix}${street}`
      : prefix || null;

    const rawCategory = asText(item?.type);
    const category = rawCategory ? rawCategory.split(";")[0] || null : null;

    results.push({
      name: name.slice(0, 120),
      address: address ? address.slice(0, 300) : null,
      lng: loc.lng,
      lat: loc.lat,
      coordSystem: "gcj02",
      region: "cn",
      provider: "amap",
      providerPlaceId: asText(item?.id)?.slice(0, 120) ?? null,
      category: category ? category.slice(0, 80) : null,
      city: cityname ?? pname,
    });
  }
  return results;
}

const ALLOWED_PROXY_VERSIONS = new Set(["v3", "v4", "v5"]);
const SAFE_SEGMENT = /^[A-Za-z0-9._-]+$/;

/**
 * Validates the path segments forwarded by `/api/amap/service/[...path]`.
 * Prevents path traversal or arbitrary endpoint probing.
 */
export function validateAmapProxyPath(segments: string[]): string | null {
  if (segments.length < 2 || segments.length > 8) return null;
  if (!ALLOWED_PROXY_VERSIONS.has(segments[0])) return null;
  for (const seg of segments) {
    if (!seg || seg === "." || seg === ".." || !SAFE_SEGMENT.test(seg)) return null;
  }
  return segments.join("/");
}

export class AmapPlaceSearchProvider implements PlaceSearchProvider {
  readonly id = "amap";
  readonly region = "cn" as const;
  readonly coordSystem = "gcj02" as const;

  constructor(private readonly apiKey: string) {}

  async search(query: string, options?: PlaceSearchOptions): Promise<PlaceSearchResult[]> {
    const q = query.trim();
    if (!q) return [];

    const url = new URL("/v3/place/text", AMAP_REST_BASE);
    url.searchParams.set("key", this.apiKey);
    url.searchParams.set("keywords", q);
    url.searchParams.set("offset", String(Math.min(Math.max(options?.limit ?? 8, 1), 20)));
    url.searchParams.set("page", "1");
    url.searchParams.set("extensions", "base");
    if (options?.city?.trim()) {
      url.searchParams.set("city", options.city.trim());
    }

    const res = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      throw new Error(`AMap search HTTP ${res.status}`);
    }
    const body = (await res.json()) as { status?: string; info?: string; pois?: unknown };
    if (body.status !== "1") {
      throw new Error(`AMap search failed: ${body.info ?? "unknown"}`);
    }
    return normalizeAmapPois(body.pois);
  }
}

export class AmapGeocodingProvider implements GeocodingProvider {
  readonly id = "amap";
  readonly region = "cn" as const;

  constructor(private readonly apiKey: string) {}

  /**
   * City / district names for a partly typed destination ("杭", "大理").
   * Merges AMap's administrative-district lookup with the cities behind
   * input tips (so scenic spots like "九寨沟" still suggest their area).
   */
  async suggestDestinations(query: string, limit = 6): Promise<string[]> {
    const q = query.trim();
    if (!q) return [];
    const out: string[] = [];
    const push = (name: string | null) => {
      if (name && !out.includes(name) && out.length < limit) out.push(name);
    };

    const district = new URL("/v3/config/district", AMAP_REST_BASE);
    district.searchParams.set("key", this.apiKey);
    district.searchParams.set("keywords", q);
    district.searchParams.set("subdistrict", "0");
    const tips = new URL("/v3/assistant/inputtips", AMAP_REST_BASE);
    tips.searchParams.set("key", this.apiKey);
    tips.searchParams.set("keywords", q);
    tips.searchParams.set("datatype", "all");

    const [d, t] = await Promise.allSettled([
      fetch(district, { cache: "no-store", signal: AbortSignal.timeout(6000) }).then((r) => r.json()),
      fetch(tips, { cache: "no-store", signal: AbortSignal.timeout(6000) }).then((r) => r.json()),
    ]);

    if (d.status === "fulfilled" && d.value?.status === "1" && Array.isArray(d.value.districts)) {
      for (const row of d.value.districts as Array<{ name?: unknown; level?: unknown }>) {
        if (["province", "city", "district"].includes(String(row.level))) push(asText(row.name));
      }
    }
    if (t.status === "fulfilled" && t.value?.status === "1" && Array.isArray(t.value.tips)) {
      for (const tip of t.value.tips as Array<{ district?: unknown }>) {
        push(cityFromDistrict(asText(tip.district)));
      }
    }
    return out;
  }

  async geocode(address: string, city?: string): Promise<GeocodeResult | null> {
    const addr = address.trim();
    if (!addr) return null;

    const url = new URL("/v3/geocode/geo", AMAP_REST_BASE);
    url.searchParams.set("key", this.apiKey);
    url.searchParams.set("address", addr);
    if (city?.trim()) url.searchParams.set("city", city.trim());

    const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`AMap geocode HTTP ${res.status}`);
    const body = (await res.json()) as {
      status?: string;
      geocodes?: Array<{ formatted_address?: unknown; location?: unknown; city?: unknown; province?: unknown }>;
    };
    if (body.status !== "1" || !body.geocodes?.length) return null;
    const first = body.geocodes[0];
    const loc = parseAmapLocation(first.location);
    if (!loc) return null;
    return {
      name: null,
      formattedAddress: asText(first.formatted_address) ?? addr,
      lng: loc.lng,
      lat: loc.lat,
      coordSystem: "gcj02",
      region: "cn",
      city: asText(first.city) ?? asText(first.province),
      category: null,
      providerPlaceId: null,
    };
  }

  async reverseGeocode(point: LngLat & { coordSystem: "wgs84" | "gcj02" }): Promise<GeocodeResult | null> {
    const gcj = toCoordSystem(point, "gcj02");
    const url = new URL("/v3/geocode/regeo", AMAP_REST_BASE);
    url.searchParams.set("key", this.apiKey);
    url.searchParams.set("location", `${gcj.lng.toFixed(6)},${gcj.lat.toFixed(6)}`);
    url.searchParams.set("extensions", "all");
    url.searchParams.set("radius", "500");

    const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`AMap regeo HTTP ${res.status}`);
    const body = (await res.json()) as {
      status?: string;
      regeocode?: {
        formatted_address?: unknown;
        addressComponent?: { city?: unknown; province?: unknown; township?: unknown };
        aois?: Array<{ name?: unknown; id?: unknown; type?: unknown }>;
        pois?: Array<{ id?: unknown; name?: unknown; type?: unknown }>;
      };
    };
    if (body.status !== "1" || !body.regeocode) return null;
    const formatted = asText(body.regeocode.formatted_address);
    if (!formatted) return null;

    const aoi = body.regeocode.aois?.[0];
    const poi = body.regeocode.pois?.[0];
    const suggestedName =
      asText(aoi?.name) ??
      asText(poi?.name) ??
      asText(body.regeocode.addressComponent?.township) ??
      formatted.slice(0, 40);
    const rawCategory = asText(poi?.type);

    return {
      name: suggestedName ? suggestedName.slice(0, 120) : null,
      formattedAddress: formatted.slice(0, 300),
      lng: gcj.lng,
      lat: gcj.lat,
      coordSystem: "gcj02",
      region: "cn",
      city:
        asText(body.regeocode.addressComponent?.city) ??
        asText(body.regeocode.addressComponent?.province),
      category: rawCategory ? rawCategory.split(";")[0]?.slice(0, 80) || null : null,
      providerPlaceId: asText(poi?.id)?.slice(0, 120) ?? asText(aoi?.id)?.slice(0, 120) ?? null,
    };
  }
}

/** Parses AMap semicolon-delimited `lng,lat;lng,lat` polyline strings. */
export function parseAmapPolyline(polylines: Array<unknown>, maxPoints = 180): Array<[number, number]> {
  const points: Array<[number, number]> = [];
  for (const raw of polylines) {
    const str = asText(raw);
    if (!str) continue;
    for (const pair of str.split(";")) {
      const loc = parseAmapLocation(pair);
      if (!loc) continue;
      const prev = points[points.length - 1];
      if (!prev || prev[0] !== loc.lng || prev[1] !== loc.lat) {
        points.push([loc.lng, loc.lat]);
      }
    }
  }
  if (points.length <= maxPoints) return points;
  // Uniform downsampling while preserving exact start and end coordinates.
  const sampled: Array<[number, number]> = [];
  const step = (points.length - 1) / (maxPoints - 1);
  for (let i = 0; i < maxPoints - 1; i++) {
    sampled.push(points[Math.round(i * step)]);
  }
  sampled.push(points[points.length - 1]);
  return sampled;
}

export class AmapRoutingProvider implements RoutingProvider {
  readonly id = "amap";
  readonly region = "cn" as const;

  constructor(private readonly apiKey: string) {}

  async route(request: RouteRequest): Promise<RouteResult | null> {
    const origin = toCoordSystem(request.origin, "gcj02");
    const dest = toCoordSystem(request.destination, "gcj02");
    const originStr = `${origin.lng.toFixed(6)},${origin.lat.toFixed(6)}`;
    const destStr = `${dest.lng.toFixed(6)},${dest.lat.toFixed(6)}`;

    if (request.mode === "cycling") {
      const url = new URL("/v4/direction/bicycling", AMAP_REST_BASE);
      url.searchParams.set("key", this.apiKey);
      url.searchParams.set("origin", originStr);
      url.searchParams.set("destination", destStr);
      const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(10_000) });
      if (!res.ok) throw new Error(`AMap cycling HTTP ${res.status}`);
      const body = (await res.json()) as {
        errcode?: number;
        data?: { paths?: Array<{ distance?: number; duration?: number; steps?: Array<{ polyline?: unknown }> }> };
      };
      const path = body.errcode === 0 ? body.data?.paths?.[0] : undefined;
      if (!path) return null;
      const distanceMeters = Math.round(Number(path.distance));
      const durationSeconds = Math.round(Number(path.duration));
      if (!Number.isFinite(distanceMeters) || distanceMeters <= 0 || !Number.isFinite(durationSeconds) || durationSeconds <= 0) {
        return null;
      }
      return {
        provider: this.id,
        distanceMeters,
        durationSeconds,
        polyline: parseAmapPolyline((path.steps ?? []).map((s) => s.polyline)),
        coordSystem: "gcj02",
      };
    }

    if (request.mode === "transit") {
      // AMap transit requires a city code/name; if none supplied, reverse-geocode origin to get city.
      let city = request.city?.trim() || null;
      if (!city) {
        const geo = new AmapGeocodingProvider(this.apiKey);
        city = (await geo.reverseGeocode(request.origin))?.city ?? null;
      }
      if (!city) return null;

      const url = new URL("/v3/direction/transit/integrated", AMAP_REST_BASE);
      url.searchParams.set("key", this.apiKey);
      url.searchParams.set("origin", originStr);
      url.searchParams.set("destination", destStr);
      url.searchParams.set("city", city);
      const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(10_000) });
      if (!res.ok) throw new Error(`AMap transit HTTP ${res.status}`);
      const body = (await res.json()) as {
        status?: string;
        route?: {
          transits?: Array<{
            distance?: string;
            duration?: string;
            segments?: Array<{
              walking?: { steps?: Array<{ polyline?: unknown }> };
              bus?: { buslines?: Array<{ polyline?: unknown }> };
            }>;
          }>;
        };
      };
      const transit = body.status === "1" ? body.route?.transits?.[0] : undefined;
      if (!transit) return null;
      const distanceMeters = Math.round(Number(transit.distance));
      const durationSeconds = Math.round(Number(transit.duration));
      if (!Number.isFinite(distanceMeters) || distanceMeters <= 0 || !Number.isFinite(durationSeconds) || durationSeconds <= 0) {
        return null;
      }
      const lines: unknown[] = [];
      for (const seg of transit.segments ?? []) {
        for (const step of seg.walking?.steps ?? []) lines.push(step.polyline);
        for (const bus of seg.bus?.buslines ?? []) lines.push(bus.polyline);
      }
      return {
        provider: this.id,
        distanceMeters,
        durationSeconds,
        polyline: parseAmapPolyline(lines),
        coordSystem: "gcj02",
      };
    }

    // driving / walking
    const endpoint = request.mode === "walking" ? "/v3/direction/walking" : "/v3/direction/driving";
    const url = new URL(endpoint, AMAP_REST_BASE);
    url.searchParams.set("key", this.apiKey);
    url.searchParams.set("origin", originStr);
    url.searchParams.set("destination", destStr);
    if (request.mode === "driving") {
      url.searchParams.set("extensions", "base");
    }

    const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error(`AMap ${request.mode} HTTP ${res.status}`);
    const body = (await res.json()) as {
      status?: string;
      route?: {
        paths?: Array<{
          distance?: string;
          duration?: string;
          steps?: Array<{ polyline?: unknown }>;
        }>;
      };
    };
    const path = body.status === "1" ? body.route?.paths?.[0] : undefined;
    if (!path) return null;
    const distanceMeters = Math.round(Number(path.distance));
    const durationSeconds = Math.round(Number(path.duration));
    if (!Number.isFinite(distanceMeters) || distanceMeters <= 0 || !Number.isFinite(durationSeconds) || durationSeconds <= 0) {
      return null;
    }
    return {
      provider: this.id,
      distanceMeters,
      durationSeconds,
      polyline: parseAmapPolyline((path.steps ?? []).map((s) => s.polyline)),
      coordSystem: "gcj02",
    };
  }
}
