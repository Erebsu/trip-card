import { describe, expect, it } from "vitest";
import { addCalendarDays, dayCreateSchema, itemCreateSchema, routeFetchSchema } from "./itinerary";
import { buildRouteNavigationLinks, formatDistance, formatDuration } from "./maps/types";

const TRIP_ID = "11111111-1111-4111-8111-111111111111";
const DAY_ID = "22222222-2222-4222-8222-222222222222";
const PLACE_A = "33333333-3333-4333-8333-333333333333";
const PLACE_B = "44444444-4444-4444-8444-444444444444";

describe("itinerary schemas and date helpers", () => {
  it("validates day and item creation with optional fields", () => {
    const d = dayCreateSchema.safeParse({
      tripId: TRIP_ID,
      tripDate: "2026-05-01",
      title: "  中轴线一日  ",
      summary: "",
    });
    expect(d.success).toBe(true);
    if (d.success) {
      expect(d.data.title).toBe("中轴线一日");
      expect(d.data.summary).toBeNull();
    }

    const item = itemCreateSchema.safeParse({
      tripId: TRIP_ID,
      dayId: DAY_ID,
      placeId: PLACE_A,
      title: "参观故宫",
      startTime: "09:30",
      durationMinutes: "180",
      note: "  从午门进 ",
    });
    expect(item.success).toBe(true);
    if (item.success) {
      expect(item.data.durationMinutes).toBe(180);
      expect(item.data.note).toBe("从午门进");
    }

    expect(
      itemCreateSchema.safeParse({
        tripId: TRIP_ID,
        dayId: DAY_ID,
        placeId: "",
        title: "错时间",
        startTime: "24:00",
        durationMinutes: "",
        note: "",
      }).success,
    ).toBe(false);
  });

  it("rejects identical route endpoints", () => {
    expect(
      routeFetchSchema.safeParse({
        tripId: TRIP_ID,
        dayId: DAY_ID,
        fromPlaceId: PLACE_A,
        toPlaceId: PLACE_A,
        mode: "walking",
      }).success,
    ).toBe(false);

    expect(
      routeFetchSchema.safeParse({
        tripId: TRIP_ID,
        dayId: DAY_ID,
        fromPlaceId: PLACE_A,
        toPlaceId: PLACE_B,
        mode: "walking",
      }).success,
    ).toBe(true);
  });

  it("adds calendar days without timezone shift", () => {
    expect(addCalendarDays("2026-04-30", 1)).toBe("2026-05-01");
    expect(addCalendarDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addCalendarDays(null, 2)).toBe("");
  });
});

describe("route formatting and external directions links", () => {
  it("formats meters and seconds cleanly", () => {
    expect(formatDistance(650)).toBe("650 米");
    expect(formatDistance(4250)).toBe("4.3 公里");
    expect(formatDuration(45)).toBe("1 分钟");
    expect(formatDuration(1080)).toBe("18 分钟");
    expect(formatDuration(5400)).toBe("1 小时 30 分钟");
  });

  it("generates directions links in each map app's native coordinate system", () => {
    const links = buildRouteNavigationLinks(
      { name: "故宫", lng: 116.397026, lat: 39.918058, coordSystem: "gcj02", region: "cn" },
      { name: "景山", lng: 116.396795, lat: 39.925551, coordSystem: "gcj02", region: "cn" },
      "walking",
    );
    expect(links.map((l) => l.id)).toEqual(["amap", "apple", "google"]);
    expect(links[0].url).toContain("mode=walk");
    expect(links[0].url).toContain("from=116.397026,39.918058");
    expect(links[1].url).toContain("dirflg=w");
    expect(links[2].url).toContain("travelmode=walking");
  });
});
