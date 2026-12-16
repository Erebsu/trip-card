import { describe, expect, it } from "vitest";
import { normalizeAmapPois, parseAmapLocation, parseAmapPolyline, validateAmapProxyPath } from "./amap-server";

describe("AMap response normalization", () => {
  it("parses valid lng,lat strings and rejects bad inputs", () => {
    expect(parseAmapLocation("116.397026,39.918058")).toEqual({
      lng: 116.397026,
      lat: 39.918058,
    });
    expect(parseAmapLocation([])).toBeNull();
    expect(parseAmapLocation("200,39.9")).toBeNull();
    expect(parseAmapLocation("not-a-coord")).toBeNull();
  });

  it("normalizes AMap POIs including empty-array fields and municipality deduplication", () => {
    const results = normalizeAmapPois([
      {
        id: "B000A8UIN8",
        name: "故宫博物院",
        type: "风景名胜;博物馆;博物馆",
        address: "景山前街4号",
        location: "116.397026,39.918058",
        pname: "北京市",
        cityname: "北京市",
        adname: "东城区",
      },
      {
        id: "B000A81234",
        name: "天安门广场",
        type: [],
        address: [],
        location: "116.397477,39.908692",
        pname: "北京市",
        cityname: "北京市",
        adname: "东城区",
      },
      {
        // malformed location should be skipped
        id: "BAD",
        name: "Broken",
        location: "",
      },
    ]);

    expect(results).toHaveLength(2);
    expect(results[0]).toEqual({
      name: "故宫博物院",
      address: "北京市东城区景山前街4号",
      lng: 116.397026,
      lat: 39.918058,
      coordSystem: "gcj02",
      region: "cn",
      provider: "amap",
      providerPlaceId: "B000A8UIN8",
      category: "风景名胜",
      city: "北京市",
    });
    expect(results[1].address).toBe("北京市东城区");
    expect(results[1].category).toBeNull();
  });
});

describe("AMap security proxy path validation", () => {
  it("allows standard v3/v4/v5 service paths", () => {
    expect(validateAmapProxyPath(["v3", "config", "district"])).toBe("v3/config/district");
    expect(validateAmapProxyPath(["v4", "map", "styles"])).toBe("v4/map/styles");
    expect(validateAmapProxyPath(["v5", "place", "text"])).toBe("v5/place/text");
  });

  it("blocks traversal, unknown versions, and malformed segments", () => {
    expect(validateAmapProxyPath(["v3"])).toBeNull();
    expect(validateAmapProxyPath(["v2", "place", "text"])).toBeNull();
    expect(validateAmapProxyPath(["v3", "..", "secret"])).toBeNull();
    expect(validateAmapProxyPath(["v3", "place", "a/b"])).toBeNull();
    expect(validateAmapProxyPath(["v3", "a", "b", "c", "d", "e", "f", "g", "h"])).toBeNull();
  });
});

describe("AMap polyline parsing", () => {
  it("deduplicates seam vertices and downsamples long polylines preserving endpoints", () => {
    const pts = parseAmapPolyline(["116.39,39.91;116.40,39.92", "116.40,39.92;116.41,39.93"]);
    expect(pts).toEqual([
      [116.39, 39.91],
      [116.4, 39.92],
      [116.41, 39.93],
    ]);

    const many = Array.from({ length: 500 }, (_, i) => `${(116 + i * 0.0001).toFixed(6)},39.900000`).join(";");
    const sampled = parseAmapPolyline([many], 50);
    expect(sampled).toHaveLength(50);
    expect(sampled[0][0]).toBeCloseTo(116, 6);
    expect(sampled[49][0]).toBeCloseTo(116 + 499 * 0.0001, 6);
  });
});
