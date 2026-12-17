import { describe, expect, it } from "vitest";
import { wgs84ToGcj02 } from "./coords";
import { defaultMapRegionForPlaces, placeCreateSchema, placeUpdateNoteSchema } from "./places";
import { buildNavigationLinks, buildServiceLinks, fromDbPlace, inferPlaceKind } from "./types";

const TRIP_ID = "11111111-1111-4111-8111-111111111111";
const PLACE_ID = "22222222-2222-4222-8222-222222222222";

describe("place schemas", () => {
  it("accepts a valid AMap place and trims blank optional fields to null", () => {
    const parsed = placeCreateSchema.safeParse({
      tripId: TRIP_ID,
      name: "  故宫博物院 ",
      address: "  ",
      lng: "116.397026",
      lat: "39.918058",
      coordSystem: "gcj02",
      region: "cn",
      provider: "amap",
      providerPlaceId: "B000A8UIN8",
      category: "",
      note: "  提前预约 ",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.name).toBe("故宫博物院");
      expect(parsed.data.address).toBeNull();
      expect(parsed.data.category).toBeNull();
      expect(parsed.data.note).toBe("提前预约");
      expect(parsed.data.lng).toBeCloseTo(116.397026, 6);
    }
  });

  it("rejects out-of-range coordinates and non-finite numbers", () => {
    for (const bad of [
      { lng: "181", lat: "39.9" },
      { lng: "116.4", lat: "-91" },
      { lng: "NaN", lat: "39.9" },
      { lng: "Infinity", lat: "39.9" },
    ]) {
      const r = placeCreateSchema.safeParse({
        tripId: TRIP_ID,
        name: "Test",
        address: "",
        ...bad,
        coordSystem: "wgs84",
        region: "intl",
        provider: "manual",
        providerPlaceId: "",
        category: "",
        note: "",
      });
      expect(r.success).toBe(false);
    }
  });

  it("validates place note updates", () => {
    expect(
      placeUpdateNoteSchema.safeParse({ id: PLACE_ID, tripId: TRIP_ID, name: "西湖", note: "" }).success,
    ).toBe(true);
    expect(
      placeUpdateNoteSchema.safeParse({ id: PLACE_ID, tripId: TRIP_ID, name: "   ", note: "" }).success,
    ).toBe(false);
  });

  it("parses eat/stay records: kind, stars and price", () => {
    const base = { id: PLACE_ID, tripId: TRIP_ID, name: "楼外楼", note: "西湖醋鱼不错" };
    const eat = placeUpdateNoteSchema.parse({ ...base, kind: "eat", rating: "4", price: " ¥120 " });
    expect(eat).toMatchObject({ kind: "eat", rating: 4, price: "¥120" });

    const plain = placeUpdateNoteSchema.parse(base);
    expect(plain).toMatchObject({ kind: "sight", rating: null, price: null });

    expect(placeUpdateNoteSchema.parse({ ...base, kind: "stay", rating: "0" }).rating).toBeNull();
    expect(placeUpdateNoteSchema.safeParse({ ...base, kind: "eat", rating: "6" }).success).toBe(false);
    expect(placeUpdateNoteSchema.safeParse({ ...base, kind: "shop" }).success).toBe(false);
  });

  it("guesses eat / stay from the map category when adding", () => {
    expect(inferPlaceKind("楼外楼", "餐饮服务;中餐厅")).toBe("eat");
    expect(inferPlaceKind("西湖国宾馆", "住宿服务;宾馆酒店")).toBe("stay");
    expect(inferPlaceKind("断桥残雪", "风景名胜")).toBe("sight");
  });
});

describe("navigation links and region selection", () => {
  it("converts coordinates to each app's expected system", () => {
    const wgs = { lng: 116.391275, lat: 39.906217 };
    const expectedGcj = wgs84ToGcj02(wgs);
    const links = buildNavigationLinks({
      name: "天安门",
      ...wgs,
      coordSystem: "wgs84",
      region: "cn",
    });

    expect(links.map((l) => l.id)).toEqual(["amap", "apple", "google"]);
    expect(links[0].url).toContain(
      `position=${expectedGcj.lng.toFixed(6)},${expectedGcj.lat.toFixed(6)}`,
    );
    expect(links[1].url).toContain(`ll=${wgs.lat.toFixed(6)},${wgs.lng.toFixed(6)}`);
    expect(links[2].url).toContain(`query=${wgs.lat.toFixed(6)},${wgs.lng.toFixed(6)}`);
  });

  it("orders Google first for international places", () => {
    const links = buildNavigationLinks({
      name: "Tokyo Station",
      lng: 139.767125,
      lat: 35.681236,
      coordSystem: "wgs84",
      region: "intl",
    });
    expect(links.map((l) => l.id)).toEqual(["google", "apple", "amap"]);
  });

  it("maps DB rows and chooses default map region", () => {
    const p = fromDbPlace({
      id: PLACE_ID,
      name: "Tokyo Station",
      address: null,
      lng: 139.767125,
      lat: 35.681236,
      coord_system: "wgs84",
      region: "intl",
      provider: "manual",
      provider_place_id: null,
      category: null,
      note: null,
      sort_order: 0,
    });
    expect(p.coordSystem).toBe("wgs84");
    expect(defaultMapRegionForPlaces([])).toBe("cn");
    expect(defaultMapRegionForPlaces([p])).toBe("intl");
    expect(defaultMapRegionForPlaces([p, { region: "cn" }])).toBe("cn");
  });

  it("auto-generates zero-config service links by landmark kind and region", () => {
    const hotel = buildServiceLinks({ name: "净月潭温泉酒店", category: "民宿酒店", region: "cn" });
    expect(hotel.map((l) => l.label)).toEqual(["美团查房", "小红书实拍"]);

    const food = buildServiceLinks({ name: "四季民福烤鸭", category: "美食咖啡", region: "cn" });
    expect(food.map((l) => l.label)).toEqual(["美团/点评", "小红书探店"]);

    const station = buildServiceLinks({ name: "长春站", category: "交通设施", region: "cn" });
    expect(station).toEqual([]);

    const intlHotel = buildServiceLinks({ name: "Park Hyatt Tokyo", category: "hotel", region: "intl" });
    expect(intlHotel.map((l) => l.label)).toEqual(["Booking 查房", "小红书实拍"]);
  });
});
