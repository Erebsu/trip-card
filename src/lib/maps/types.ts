import { toCoordSystem, type CoordSystem, type LngLat, type MapRegion } from "./coords";
import { inferLandmarkKind } from "./landmarks";

/** What a place is on the postcard: a sight, a meal ("吃过") or a stay ("住过"). */
export const PLACE_KINDS = ["sight", "eat", "stay"] as const;
export type PlaceKind = (typeof PLACE_KINDS)[number];

export const placeKindLabel: Record<PlaceKind, string> = {
  sight: "景点",
  eat: "吃过",
  stay: "住过",
};

/** Default kind for a newly added place, guessed from its name / map category. */
export function inferPlaceKind(name: string, category: string | null | undefined): PlaceKind {
  const k = inferLandmarkKind(name, category);
  return k === "food" ? "eat" : k === "stay" ? "stay" : "sight";
}

/** Sanitized place shape shared by trip editor, NFC card page, and map renderers. */
export type PlaceSummary = {
  id: string;
  name: string;
  address: string | null;
  lng: number;
  lat: number;
  coordSystem: CoordSystem;
  region: MapRegion;
  provider: string;
  providerPlaceId: string | null;
  category: string | null;
  note: string | null;
  sortOrder: number;
  kind: PlaceKind;
  /** 1–5 stars, eat/stay only. */
  rating: number | null;
  /** Free text, e.g. "人均 ¥80" or "¥680 / 晚". */
  price: string | null;
};

export type DbPlaceRow = {
  id: string;
  name: string;
  address: string | null;
  lng: number;
  lat: number;
  coord_system: CoordSystem;
  region: MapRegion;
  provider: string;
  provider_place_id: string | null;
  category: string | null;
  note: string | null;
  sort_order: number;
  kind?: PlaceKind | null;
  rating?: number | null;
  price?: string | null;
};

export function fromDbPlace(row: DbPlaceRow): PlaceSummary {
  const kind = PLACE_KINDS.includes(row.kind as PlaceKind) ? (row.kind as PlaceKind) : "sight";
  return {
    id: row.id,
    name: row.name,
    address: row.address,
    lng: Number(row.lng),
    lat: Number(row.lat),
    coordSystem: row.coord_system,
    region: row.region,
    provider: row.provider,
    providerPlaceId: row.provider_place_id,
    category: row.category,
    note: row.note,
    sortOrder: row.sort_order,
    kind,
    rating: row.rating == null ? null : Number(row.rating),
    price: row.price ?? null,
  };
}

export type PlaceSearchResult = {
  name: string;
  address: string | null;
  lng: number;
  lat: number;
  coordSystem: CoordSystem;
  region: MapRegion;
  provider: string;
  providerPlaceId: string | null;
  category: string | null;
  city: string | null;
};

export type PlaceSearchOptions = {
  city?: string;
  limit?: number;
};

export interface PlaceSearchProvider {
  readonly id: string;
  readonly region: MapRegion;
  readonly coordSystem: CoordSystem;
  search(query: string, options?: PlaceSearchOptions): Promise<PlaceSearchResult[]>;
}

export type GeocodeResult = {
  name: string | null;
  formattedAddress: string;
  lng: number;
  lat: number;
  coordSystem: CoordSystem;
  region: MapRegion;
  city: string | null;
  category: string | null;
  providerPlaceId: string | null;
};

export interface GeocodingProvider {
  readonly id: string;
  readonly region: MapRegion;
  geocode(address: string, city?: string): Promise<GeocodeResult | null>;
  reverseGeocode(point: LngLat & { coordSystem: CoordSystem }): Promise<GeocodeResult | null>;
}

export const ROUTE_MODES = ["driving", "walking", "cycling", "transit"] as const;
export type RouteMode = (typeof ROUTE_MODES)[number];

export const routeModeLabel: Record<RouteMode, string> = {
  driving: "驾车",
  walking: "步行",
  cycling: "骑行",
  transit: "公交/地铁",
};

export type RouteRequest = {
  origin: LngLat & { coordSystem: CoordSystem };
  destination: LngLat & { coordSystem: CoordSystem };
  mode: RouteMode;
  city?: string | null;
};

export type RouteResult = {
  provider: string;
  distanceMeters: number;
  durationSeconds: number;
  polyline: Array<[number, number]>;
  coordSystem: CoordSystem;
};

/** Only real distances/durations from a routing service — never estimates. */
export interface RoutingProvider {
  readonly id: string;
  readonly region: MapRegion;
  route(request: RouteRequest): Promise<RouteResult | null>;
}

export type TripRouteSummary = {
  id: string;
  dayId: string | null;
  fromPlaceId: string;
  toPlaceId: string;
  mode: RouteMode;
  provider: string;
  distanceMeters: number;
  durationSeconds: number;
  polyline: Array<[number, number]>;
  coordSystem: CoordSystem;
};

export type DbTripRouteRow = {
  id: string;
  day_id: string | null;
  from_place_id: string;
  to_place_id: string;
  mode: RouteMode;
  provider: string;
  distance_meters: number;
  duration_seconds: number;
  polyline: unknown;
  coord_system: CoordSystem;
};

export function fromDbTripRoute(row: DbTripRouteRow): TripRouteSummary {
  const rawPoly = Array.isArray(row.polyline) ? row.polyline : [];
  const polyline: Array<[number, number]> = [];
  for (const pt of rawPoly) {
    if (
      Array.isArray(pt) &&
      pt.length === 2 &&
      typeof pt[0] === "number" &&
      typeof pt[1] === "number" &&
      Number.isFinite(pt[0]) &&
      Number.isFinite(pt[1])
    ) {
      polyline.push([pt[0], pt[1]]);
    }
  }
  return {
    id: row.id,
    dayId: row.day_id,
    fromPlaceId: row.from_place_id,
    toPlaceId: row.to_place_id,
    mode: row.mode,
    provider: row.provider,
    distanceMeters: Number(row.distance_meters),
    durationSeconds: Number(row.duration_seconds),
    polyline,
    coordSystem: row.coord_system,
  };
}

export type ItineraryItemSummary = {
  id: string;
  dayId: string;
  placeId: string | null;
  title: string;
  startTime: string | null;
  durationMinutes: number | null;
  note: string | null;
  sortOrder: number;
};

export type DbItineraryItemRow = {
  id: string;
  day_id: string;
  place_id: string | null;
  title: string;
  start_time: string | null;
  duration_minutes: number | null;
  note: string | null;
  sort_order: number;
};

export function fromDbItineraryItem(row: DbItineraryItemRow): ItineraryItemSummary {
  return {
    id: row.id,
    dayId: row.day_id,
    placeId: row.place_id,
    title: row.title,
    startTime: row.start_time,
    durationMinutes: row.duration_minutes === null ? null : Number(row.duration_minutes),
    note: row.note,
    sortOrder: row.sort_order,
  };
}

export type TripDaySummary = {
  id: string;
  dayIndex: number;
  tripDate: string | null;
  title: string | null;
  summary: string | null;
  items: ItineraryItemSummary[];
};

export type DbTripDayRow = {
  id: string;
  day_index: number;
  trip_date: string | null;
  title: string | null;
  summary: string | null;
  items?: DbItineraryItemRow[];
};

export function fromDbTripDay(row: DbTripDayRow, items?: ItineraryItemSummary[]): TripDaySummary {
  return {
    id: row.id,
    dayIndex: Number(row.day_index),
    tripDate: row.trip_date,
    title: row.title,
    summary: row.summary,
    items: items ?? (row.items ?? []).map(fromDbItineraryItem),
  };
}

export type NavigationLink = {
  id: "amap" | "apple" | "google";
  label: string;
  url: string;
};

export interface NavigationProvider {
  buildLinks(place: Pick<PlaceSummary, "name" | "lng" | "lat" | "coordSystem" | "region">): NavigationLink[];
}

export type MapRendererProps = {
  places: PlaceSummary[];
  region: MapRegion;
  selectedPlaceId?: string | null;
  onSelectPlace?: (placeId: string) => void;
  heightClass?: string;
};

/**
 * Builds external phone navigation links using the exact coordinate system
 * expected by each map app (AMap expects GCJ-02; Apple & Google URLs use WGS84).
 */
export function buildNavigationLinks(
  place: Pick<PlaceSummary, "name" | "lng" | "lat" | "coordSystem" | "region">,
): NavigationLink[] {
  const gcj = toCoordSystem(place, "gcj02");
  const wgs = toCoordSystem(place, "wgs84");
  const name = encodeURIComponent(place.name);
  const gcjPos = `${gcj.lng.toFixed(6)},${gcj.lat.toFixed(6)}`;
  const wgsPair = `${wgs.lat.toFixed(6)},${wgs.lng.toFixed(6)}`;

  const amap: NavigationLink = {
    id: "amap",
    label: "高德地图",
    url: `https://uri.amap.com/marker?position=${gcjPos}&name=${name}&coordinate=gaode&callnative=1`,
  };
  const apple: NavigationLink = {
    id: "apple",
    label: "Apple 地图",
    url: `https://maps.apple.com/?ll=${wgsPair}&q=${name}`,
  };
  const google: NavigationLink = {
    id: "google",
    label: "Google 地图",
    url: `https://www.google.com/maps/search/?api=1&query=${wgsPair}`,
  };

  return place.region === "cn" ? [amap, apple, google] : [google, apple, amap];
}

/**
 * Builds external phone directions links from stop A to stop B using each
 * map app's native coordinate system.
 */
export function buildRouteNavigationLinks(
  from: Pick<PlaceSummary, "name" | "lng" | "lat" | "coordSystem" | "region">,
  to: Pick<PlaceSummary, "name" | "lng" | "lat" | "coordSystem" | "region">,
  mode: RouteMode = "driving",
): NavigationLink[] {
  const fromGcj = toCoordSystem(from, "gcj02");
  const toGcj = toCoordSystem(to, "gcj02");
  const fromWgs = toCoordSystem(from, "wgs84");
  const toWgs = toCoordSystem(to, "wgs84");

  const amapMode = { driving: "car", walking: "walk", cycling: "ride", transit: "bus" }[mode];
  const appleFlag = { driving: "d", walking: "w", cycling: "w", transit: "r" }[mode];
  const googleMode = { driving: "driving", walking: "walking", cycling: "bicycling", transit: "transit" }[mode];

  const amap: NavigationLink = {
    id: "amap",
    label: "高德导航",
    url: `https://uri.amap.com/navigation?from=${fromGcj.lng.toFixed(6)},${fromGcj.lat.toFixed(6)},${encodeURIComponent(from.name)}&to=${toGcj.lng.toFixed(6)},${toGcj.lat.toFixed(6)},${encodeURIComponent(to.name)}&mode=${amapMode}&coordinate=gaode&callnative=1`,
  };
  const apple: NavigationLink = {
    id: "apple",
    label: "Apple 地图",
    url: `https://maps.apple.com/?saddr=${fromWgs.lat.toFixed(6)},${fromWgs.lng.toFixed(6)}&daddr=${toWgs.lat.toFixed(6)},${toWgs.lng.toFixed(6)}&dirflg=${appleFlag}`,
  };
  const google: NavigationLink = {
    id: "google",
    label: "Google 地图",
    url: `https://www.google.com/maps/dir/?api=1&origin=${fromWgs.lat.toFixed(6)},${fromWgs.lng.toFixed(6)}&destination=${toWgs.lat.toFixed(6)},${toWgs.lng.toFixed(6)}&travelmode=${googleMode}`,
  };

  return from.region === "cn" || to.region === "cn" ? [amap, apple, google] : [google, apple, amap];
}

export function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} 米`;
  const km = meters / 1000;
  return `${km >= 100 ? Math.round(km) : km.toFixed(1)} 公里`;
}

export function formatDuration(seconds: number): string {
  const mins = Math.max(1, Math.round(seconds / 60));
  if (mins < 60) return `${mins} 分钟`;
  const h = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem === 0 ? `${h} 小时` : `${h} 小时 ${rem} 分钟`;
}

export type ServiceQuickLink = {
  id: "meituan" | "xhs" | "booking";
  label: string;
  url: string;
};

/**
 * Zero-configuration external service shortcuts inferred automatically from
 * place name, category, and region. Never requires manual URL entry.
 */
export function buildServiceLinks(
  place: Pick<PlaceSummary, "name" | "category" | "region">,
): ServiceQuickLink[] {
  const kind = inferLandmarkKind(place.name, place.category);
  if (kind === "transit") return [];

  const q = encodeURIComponent(place.name);
  const xhsUrl = `https://www.xiaohongshu.com/search_result?keyword=${q}`;
  const meituanUrl = `https://i.meituan.com/s/?w=${q}`;

  if (place.region === "intl") {
    if (kind === "stay") {
      return [
        { id: "booking", label: "Booking 查房", url: `https://www.booking.com/searchresults.html?ss=${q}` },
        { id: "xhs", label: "小红书实拍", url: xhsUrl },
      ];
    }
    return [
      { id: "xhs", label: kind === "food" ? "小红书探店" : "小红书攻略", url: xhsUrl },
    ];
  }

  if (kind === "stay") {
    return [
      { id: "meituan", label: "美团查房", url: meituanUrl },
      { id: "xhs", label: "小红书实拍", url: xhsUrl },
    ];
  }
  if (kind === "food") {
    return [
      { id: "meituan", label: "美团/点评", url: meituanUrl },
      { id: "xhs", label: "小红书探店", url: xhsUrl },
    ];
  }
  return [
    { id: "meituan", label: "美团门票", url: meituanUrl },
    { id: "xhs", label: "小红书攻略", url: xhsUrl },
  ];
}
