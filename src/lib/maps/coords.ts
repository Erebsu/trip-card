export const COORD_SYSTEMS = ["wgs84", "gcj02"] as const;
export type CoordSystem = (typeof COORD_SYSTEMS)[number];

export const MAP_REGIONS = ["cn", "intl"] as const;
export type MapRegion = (typeof MAP_REGIONS)[number];

export type LngLat = {
  lng: number;
  lat: number;
};

export type Coordinate = LngLat & {
  coordSystem: CoordSystem;
};

// Krasovsky 1940 ellipsoid constants used by GCJ-02.
const A = 6378245.0;
const EE = 0.006693421622965943;
const EARTH_RADIUS_M = 6371008.8;

/**
 * Coarse bounding box for mainland China. Outside this box GCJ-02 applies no
 * offset and coordinates match WGS84.
 */
export function isOutOfChina(lng: number, lat: number): boolean {
  return lng < 72.004 || lng > 137.8347 || lat < 0.8293 || lat > 55.8271;
}

function transformLat(x: number, y: number): number {
  let ret =
    -100.0 +
    2.0 * x +
    3.0 * y +
    0.2 * y * y +
    0.1 * x * y +
    0.2 * Math.sqrt(Math.abs(x));
  ret += ((20.0 * Math.sin(6.0 * x * Math.PI) + 20.0 * Math.sin(2.0 * x * Math.PI)) * 2.0) / 3.0;
  ret += ((20.0 * Math.sin(y * Math.PI) + 40.0 * Math.sin((y / 3.0) * Math.PI)) * 2.0) / 3.0;
  ret += ((160.0 * Math.sin((y / 12.0) * Math.PI) + 320.0 * Math.sin((y * Math.PI) / 30.0)) * 2.0) / 3.0;
  return ret;
}

function transformLng(x: number, y: number): number {
  let ret =
    300.0 +
    x +
    2.0 * y +
    0.1 * x * x +
    0.1 * x * y +
    0.1 * Math.sqrt(Math.abs(x));
  ret += ((20.0 * Math.sin(6.0 * x * Math.PI) + 20.0 * Math.sin(2.0 * x * Math.PI)) * 2.0) / 3.0;
  ret += ((20.0 * Math.sin(x * Math.PI) + 40.0 * Math.sin((x / 3.0) * Math.PI)) * 2.0) / 3.0;
  ret += ((150.0 * Math.sin((x / 12.0) * Math.PI) + 300.0 * Math.sin((x / 30.0) * Math.PI)) * 2.0) / 3.0;
  return ret;
}

function gcjDelta(lng: number, lat: number): LngLat {
  const radLat = (lat / 180.0) * Math.PI;
  let magic = Math.sin(radLat);
  magic = 1 - EE * magic * magic;
  const sqrtMagic = Math.sqrt(magic);
  const dLat =
    (transformLat(lng - 105.0, lat - 35.0) * 180.0) /
    (((A * (1 - EE)) / (magic * sqrtMagic)) * Math.PI);
  const dLng =
    (transformLng(lng - 105.0, lat - 35.0) * 180.0) /
    ((A / sqrtMagic) * Math.cos(radLat) * Math.PI);
  return { lng: dLng, lat: dLat };
}

/** Converts a WGS84 coordinate to GCJ-02 (no-op outside China). */
export function wgs84ToGcj02(point: LngLat): LngLat {
  if (isOutOfChina(point.lng, point.lat)) return { ...point };
  const d = gcjDelta(point.lng, point.lat);
  return { lng: point.lng + d.lng, lat: point.lat + d.lat };
}

/**
 * Converts a GCJ-02 coordinate to WGS84 using fixed-point iteration so
 * round-trip error stays well below 1 millimeter.
 */
export function gcj02ToWgs84(point: LngLat): LngLat {
  if (isOutOfChina(point.lng, point.lat)) return { ...point };
  let wgsLng = point.lng;
  let wgsLat = point.lat;
  for (let i = 0; i < 8; i++) {
    const gcj = wgs84ToGcj02({ lng: wgsLng, lat: wgsLat });
    const dLng = gcj.lng - point.lng;
    const dLat = gcj.lat - point.lat;
    wgsLng -= dLng;
    wgsLat -= dLat;
    if (Math.abs(dLng) < 1e-11 && Math.abs(dLat) < 1e-11) break;
  }
  return { lng: wgsLng, lat: wgsLat };
}

/** Converts a tagged coordinate into the target system before rendering or routing. */
export function toCoordSystem(point: Coordinate, target: CoordSystem): LngLat {
  if (point.coordSystem === target) return { lng: point.lng, lat: point.lat };
  return target === "gcj02" ? wgs84ToGcj02(point) : gcj02ToWgs84(point);
}

/** Each map region renders in one fixed coordinate system. */
export function targetCoordSystemForRegion(region: MapRegion): CoordSystem {
  return region === "cn" ? "gcj02" : "wgs84";
}

export function detectRegion(lng: number, lat: number): MapRegion {
  return isOutOfChina(lng, lat) ? "intl" : "cn";
}

/** Great-circle distance in meters (Haversine). */
export function distanceMeters(a: LngLat, b: LngLat): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}
