import { describe, expect, it } from "vitest";
import { cardUrl, isCardTokenFormat, siteUrlWarning, visitorView } from "./cards";

describe("isCardTokenFormat", () => {
  it("accepts 43-char base64url tokens only", () => {
    expect(isCardTokenFormat("A".repeat(43))).toBe(true);
    expect(isCardTokenFormat("aZ09-_".repeat(7) + "x")).toBe(true);
    expect(isCardTokenFormat("A".repeat(42))).toBe(false);
    expect(isCardTokenFormat("A".repeat(44))).toBe(false);
    expect(isCardTokenFormat("A".repeat(42) + "=")).toBe(false);
    expect(isCardTokenFormat("A".repeat(42) + "/")).toBe(false);
    expect(isCardTokenFormat("../" + "A".repeat(40))).toBe(false);
    expect(isCardTokenFormat(null)).toBe(false);
  });
});

describe("cardUrl", () => {
  it("joins without double slashes", () => {
    expect(cardUrl("https://trip.example/", "tok")).toBe("https://trip.example/c/tok");
    expect(cardUrl("https://trip.example", "tok")).toBe("https://trip.example/c/tok");
  });
});

describe("siteUrlWarning", () => {
  it.each([
    ["http://localhost:3000/c/x", "localhost"],
    ["http://127.0.0.1:3000/c/x", "localhost"],
    ["http://192.168.1.20:3000/c/x", "lan"],
    ["http://10.0.0.5:3000/c/x", "lan"],
    ["http://172.20.1.1/c/x", "lan"],
    ["http://172.40.1.1/c/x", null],
    ["https://trip.example/c/x", null],
    ["not a url", "localhost"],
  ])("%s → %s", (url, expected) => {
    expect(siteUrlWarning(url)).toBe(expected);
  });
});

describe("visitorView", () => {
  const trip = { status: "active", visibility: "unlisted" };
  const base = { status: "active" as const, visibility: "public" as const, trip, tripBindable: true };
  it("follows the same precedence as get_card_page", () => {
    expect(visitorView(base)).toBe("ok");
    expect(visitorView({ ...base, status: "lost", visibility: "private" })).toBe("lost");
    expect(visitorView({ ...base, status: "revoked" })).toBe("revoked");
    expect(visitorView({ ...base, visibility: "private", trip: null })).toBe("private");
    expect(visitorView({ ...base, trip: null })).toBe("no_trip");
    expect(visitorView({ ...base, trip: { ...trip, status: "trashed" } })).toBe("no_trip");
    expect(visitorView({ ...base, tripBindable: false })).toBe("no_trip");
    expect(visitorView({ ...base, trip: { ...trip, visibility: "private" } })).toBe("trip_private");
    expect(visitorView({ ...base, trip: { status: "archived", visibility: "public" } })).toBe("ok");
  });
});
