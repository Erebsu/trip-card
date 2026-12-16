import { describe, expect, it } from "vitest";
import { formatDateRange, parseTripForm } from "./trips";

function form(fields: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
}

describe("parseTripForm", () => {
  it("trims and turns empty optional fields into null", () => {
    const r = parseTripForm(form({ title: "  京都  ", destination: " ", startDate: "", endDate: "", summary: "" }));
    expect(r.success).toBe(true);
    expect(r.data).toEqual({ title: "京都", destination: null, startDate: null, endDate: null, summary: null });
  });

  it("requires a title and enforces DB length limits", () => {
    expect(parseTripForm(form({ title: "   " })).success).toBe(false);
    expect(parseTripForm(form({ title: "a".repeat(121) })).success).toBe(false);
    expect(parseTripForm(form({ title: "a".repeat(120) })).success).toBe(true);
    expect(parseTripForm(form({ title: "x", summary: "s".repeat(4001) })).success).toBe(false);
  });

  it("rejects end before start and malformed dates", () => {
    const r = parseTripForm(form({ title: "x", startDate: "2026-05-02", endDate: "2026-05-01" }));
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].path).toEqual(["endDate"]);
    expect(parseTripForm(form({ title: "x", startDate: "2026-13-01" })).success).toBe(false);
    expect(parseTripForm(form({ title: "x", startDate: "tomorrow" })).success).toBe(false);
    expect(parseTripForm(form({ title: "x", startDate: "2026-05-01", endDate: "2026-05-01" })).success).toBe(true);
  });

  it("treats missing fields as empty", () => {
    expect(parseTripForm(form({ title: "x" })).data?.startDate).toBeNull();
  });
});

describe("formatDateRange", () => {
  it.each([
    ["2026-04-01", "2026-04-07", "2026年4月1日 – 7日"],
    ["2026-04-28", "2026-05-03", "2026年4月28日 – 5月3日"],
    ["2026-12-30", "2027-01-02", "2026年12月30日 – 2027年1月2日"],
    ["2026-04-01", "2026-04-01", "2026年4月1日"],
    ["2026-04-01", null, "2026年4月1日 出发"],
    [null, "2026-04-01", "2026年4月1日 结束"],
    [null, null, null],
  ])("%s → %s", (start, end, expected) => {
    expect(formatDateRange(start, end)).toBe(expected);
  });
});
