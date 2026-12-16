import { describe, expect, it } from "vitest";
import { safeNextPath } from "./safe-redirect";

describe("safeNextPath", () => {
  it.each([
    ["/dashboard", "/dashboard"],
    ["/c/abc?x=1#y", "/c/abc?x=1#y"],
    ["/reset-password", "/reset-password"],
  ])("keeps %s", (input, out) => expect(safeNextPath(input)).toBe(out));

  it.each([
    "https://evil.example",
    "//evil.example",
    "/\\evil.example",
    "/\t/evil.example",
    "javascript:alert(1)",
    "",
    null,
    undefined,
    42,
    "dashboard",
    "/" + "a".repeat(600),
  ])("rejects %s", (input) => expect(safeNextPath(input)).toBe("/dashboard"));
});
