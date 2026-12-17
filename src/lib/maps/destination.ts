/**
 * Helpers that turn a free-text trip destination ("浙江 · 杭州",
 * "日本 · 京都、大阪") into something a place search can use as its city.
 */

const SEGMENT_SPLIT = /[·•|]/;
const ITEM_SPLIT = /[、,，/;；\s]+/;

/** Best single city to bias place search towards, or null. */
export function searchCityFromDestination(destination: string | null | undefined): string | null {
  if (!destination) return null;
  const segments = destination
    .split(SEGMENT_SPLIT)
    .map((s) => s.trim())
    .filter(Boolean);
  // "浙江 · 杭州" -> the last, most specific segment.
  const last = segments.at(-1);
  if (!last) return null;
  const first = last.split(ITEM_SPLIT).find(Boolean)?.trim();
  if (!first) return null;
  return first.slice(0, 40);
}

/**
 * City-level name from an AMap district string such as "浙江省杭州市西湖区".
 * Province-level cities ("北京市朝阳区") and autonomous regions are handled;
 * returns null when no city can be found.
 */
export function cityFromDistrict(district: string | null | undefined): string | null {
  if (!district) return null;
  const d = district.trim();
  const m = d.match(/^(?:.+?(?:省|自治区|特别行政区))?(.+?(?:市|自治州|地区|盟))/);
  if (m) return m[1];
  return null;
}
