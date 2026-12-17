import { describe, expect, it } from "vitest";
import { cityFromDistrict, searchCityFromDestination } from "./destination";

describe("searchCityFromDestination", () => {
  it.each([
    ["杭州", "杭州"],
    ["浙江 · 杭州", "杭州"],
    ["日本 · 京都、大阪", "京都"],
    ["云南·大理, 丽江", "大理"],
    ["  成都  ", "成都"],
    ["", null],
    [null, null],
    [" · ", null],
  ])("%j -> %j", (input, expected) => {
    expect(searchCityFromDestination(input)).toBe(expected);
  });
});

describe("cityFromDistrict", () => {
  it.each([
    ["浙江省杭州市西湖区", "杭州市"],
    ["北京市朝阳区", "北京市"],
    ["云南省大理白族自治州大理市", "大理白族自治州"],
    ["新疆维吾尔自治区乌鲁木齐市天山区", "乌鲁木齐市"],
    ["西藏自治区阿里地区", "阿里地区"],
    ["", null],
    [null, null],
  ])("%j -> %j", (input, expected) => {
    expect(cityFromDistrict(input)).toBe(expected);
  });
});
