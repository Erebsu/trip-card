import { describe, expect, it } from "vitest";
import {
  detectRegion,
  distanceMeters,
  gcj02ToWgs84,
  isOutOfChina,
  targetCoordSystemForRegion,
  toCoordSystem,
  wgs84ToGcj02,
  type LngLat,
} from "./coords";

/**
 * Known control points across mainland China (WGS84) with approximate GCJ-02
 * reference positions (tolerance 15m for independent implementations).
 */
const CN_CONTROL_POINTS: Array<{
  name: string;
  wgs84: LngLat;
  gcj02Ref: LngLat;
}> = [
  {
    name: "Beijing Tiananmen",
    wgs84: { lng: 116.391275, lat: 39.906217 },
    gcj02Ref: { lng: 116.397517, lat: 39.907621 },
  },
  {
    name: "Shanghai Oriental Pearl",
    wgs84: { lng: 121.495194, lat: 31.241717 },
    gcj02Ref: { lng: 121.499763, lat: 31.239702 },
  },
  {
    name: "Guangzhou Canton Tower",
    wgs84: { lng: 113.319146, lat: 23.109131 },
    gcj02Ref: { lng: 113.32452, lat: 23.10647 },
  },
  {
    name: "Chengdu Chunxi Road",
    wgs84: { lng: 104.078556, lat: 30.65742 },
    gcj02Ref: { lng: 104.08106, lat: 30.65502 },
  },
  {
    name: "Shenzhen Civic Center",
    wgs84: { lng: 114.054543, lat: 22.546053 },
    gcj02Ref: { lng: 114.059653, lat: 22.54333 },
  },
];

const INTL_CONTROL_POINTS: Array<{ name: string; point: LngLat }> = [
  { name: "Tokyo Station", point: { lng: 139.767125, lat: 35.681236 } },
  { name: "London Big Ben", point: { lng: -0.124625, lat: 51.500729 } },
  { name: "New York Times Square", point: { lng: -73.98513, lat: 40.758896 } },
  { name: "Sydney Opera House", point: { lng: 151.215297, lat: -33.856784 } },
];

describe("WGS84 <-> GCJ-02 coordinate conversion", () => {
  it("matches known mainland China control points and preserves realistic offset", () => {
    for (const cp of CN_CONTROL_POINTS) {
      expect(isOutOfChina(cp.wgs84.lng, cp.wgs84.lat)).toBe(false);
      expect(detectRegion(cp.wgs84.lng, cp.wgs84.lat)).toBe("cn");

      const gcj = wgs84ToGcj02(cp.wgs84);
      const offsetFromWgs = distanceMeters(cp.wgs84, gcj);
      // GCJ-02 offset in mainland China is typically ~50m–700m
      expect(offsetFromWgs, `${cp.name} offset`).toBeGreaterThan(50);
      expect(offsetFromWgs, `${cp.name} offset`).toBeLessThan(800);

      const refError = distanceMeters(gcj, cp.gcj02Ref);
      expect(refError, `${cp.name} ref error`).toBeLessThan(20);
    }
  });

  it("achieves sub-centimeter round-trip accuracy in both directions", () => {
    for (const cp of CN_CONTROL_POINTS) {
      const roundTripWgs = gcj02ToWgs84(wgs84ToGcj02(cp.wgs84));
      expect(distanceMeters(cp.wgs84, roundTripWgs), `${cp.name} WGS->GCJ->WGS`).toBeLessThan(0.01);

      const roundTripGcj = wgs84ToGcj02(gcj02ToWgs84(cp.gcj02Ref));
      expect(distanceMeters(cp.gcj02Ref, roundTripGcj), `${cp.name} GCJ->WGS->GCJ`).toBeLessThan(0.01);
    }
  });

  it("leaves coordinates outside China unchanged", () => {
    for (const cp of INTL_CONTROL_POINTS) {
      expect(isOutOfChina(cp.point.lng, cp.point.lat)).toBe(true);
      expect(detectRegion(cp.point.lng, cp.point.lat)).toBe("intl");
      expect(wgs84ToGcj02(cp.point)).toEqual(cp.point);
      expect(gcj02ToWgs84(cp.point)).toEqual(cp.point);
    }
  });

  it("toCoordSystem is an exact no-op when source equals target and converts mixed systems", () => {
    const p = CN_CONTROL_POINTS[0].wgs84;
    expect(toCoordSystem({ ...p, coordSystem: "wgs84" }, "wgs84")).toEqual(p);
    const asGcj = toCoordSystem({ ...p, coordSystem: "wgs84" }, "gcj02");
    const backToWgs = toCoordSystem({ ...asGcj, coordSystem: "gcj02" }, "wgs84");
    expect(distanceMeters(p, backToWgs)).toBeLessThan(0.01);
  });

  it("maps each region to its canonical rendering coordinate system", () => {
    expect(targetCoordSystemForRegion("cn")).toBe("gcj02");
    expect(targetCoordSystemForRegion("intl")).toBe("wgs84");
  });
});
