import { describe, expect, it } from "vitest";
import {
  inviteCreateSchema,
  inviteUrl,
  journalCreateSchema,
  photoMetaSchema,
  shareUrl,
} from "./phase6";

const TRIP_ID = "11111111-1111-4111-8111-111111111111";

describe("phase 6 schemas and URL helpers", () => {
  it("builds clean share and invite URLs", () => {
    expect(shareUrl("https://trip.example.com/", "abc")).toBe("https://trip.example.com/s/abc");
    expect(inviteUrl("https://trip.example.com///", "xyz")).toBe("https://trip.example.com/invite/xyz");
  });

  it("validates photo metadata, journal entries, and invitations", () => {
    const p = photoMetaSchema.safeParse({
      tripId: TRIP_ID,
      dayId: "",
      placeId: "",
      caption: "  日落时分  ",
      takenAt: "2026-05-01",
    });
    expect(p.success).toBe(true);
    if (p.success) {
      expect(p.data.caption).toBe("日落时分");
      expect(p.data.dayId).toBeNull();
    }

    expect(
      journalCreateSchema.safeParse({
        tripId: TRIP_ID,
        dayId: "",
        placeId: "",
        title: "随笔",
        body: "   ",
      }).success,
    ).toBe(false);

    expect(
      inviteCreateSchema.safeParse({
        tripId: TRIP_ID,
        role: "editor",
        note: "一起规划",
      }).success,
    ).toBe(true);
  });
});
