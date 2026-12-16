import { describe, expect, it } from "vitest";
import { isPlaceholderEmail, parseLoginIdentifier, placeholderEmail, usernameSchema } from "./login-identity";

describe("parseLoginIdentifier", () => {
  it.each([
    ["Alice@QQ.com ", { kind: "email", email: "alice@qq.com" }],
    ["  Trip_Fan ", { kind: "username", username: "trip_fan" }],
    ["ab", null],
    ["has space", null],
    ["not-an@email", null],
    ["", null],
    [42, null],
  ])("%j -> %j", (raw, expected) => {
    expect(parseLoginIdentifier(raw)).toEqual(expected);
  });
});

describe("placeholder emails", () => {
  it("round-trips and is recognised", () => {
    const e = placeholderEmail();
    expect(e).toMatch(/^u-[0-9a-f-]{36}@users\.tripcard\.invalid$/);
    expect(placeholderEmail()).not.toBe(e);
    expect(isPlaceholderEmail(e)).toBe(true);
    expect(isPlaceholderEmail("TRIP_FAN@USERS.TRIPCARD.INVALID")).toBe(true);
    expect(isPlaceholderEmail("someone@qq.com")).toBe(false);
    expect(isPlaceholderEmail(null)).toBe(false);
  });
});

describe("usernameSchema", () => {
  it("lowercases and validates", () => {
    expect(usernameSchema.parse(" Hello_123 ")).toBe("hello_123");
    expect(usernameSchema.safeParse("中文名").success).toBe(false);
    expect(usernameSchema.safeParse("a-b-c").success).toBe(false);
  });
});
