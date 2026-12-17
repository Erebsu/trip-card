import { z } from "zod";
import { COORD_SYSTEMS, MAP_REGIONS, type MapRegion } from "./coords";
import { PLACE_KINDS, type PlaceSummary } from "./types";

const optionalText = (max: number, msg: string) =>
  z
    .string()
    .trim()
    .max(max, msg)
    .transform((v) => (v === "" ? null : v));

const finiteNumber = (min: number, max: number, msg: string) =>
  z.coerce
    .number()
    .refine((n) => Number.isFinite(n) && n >= min && n <= max, { message: msg });

/** "" = not set; omitted (undefined) = guess from the name / category. */
const optionalKind = z
  .union([z.literal(""), z.enum(PLACE_KINDS)], "类型不正确")
  .transform((v) => (v === "" ? undefined : v))
  .optional();

/** "" or "0" = no rating. */
const optionalRating = z
  .union([z.literal(""), z.coerce.number().int().min(0).max(5)], "评分是 1–5 星")
  .transform((v) => (v === "" || v === 0 ? null : v));

export const placeCreateSchema = z.object({
  tripId: z.uuid("旅行编号不正确"),
  name: z.string().trim().min(1, "请填写地点名称").max(120, "地点名称最多 120 字"),
  address: optionalText(300, "地址最多 300 字"),
  lng: finiteNumber(-180, 180, "经度必须在 -180 到 180 之间"),
  lat: finiteNumber(-90, 90, "纬度必须在 -90 到 90 之间"),
  coordSystem: z.enum(COORD_SYSTEMS, "坐标系不正确"),
  region: z.enum(MAP_REGIONS, "地区不正确"),
  provider: z.string().trim().min(1).max(40),
  providerPlaceId: optionalText(120, "来源编号过长"),
  category: optionalText(80, "分类过长"),
  note: optionalText(1000, "备注最多 1000 字"),
  kind: optionalKind,
});

export const placeUpdateNoteSchema = z.object({
  id: z.uuid("地点编号不正确"),
  tripId: z.uuid("旅行编号不正确"),
  name: z.string().trim().min(1, "请填写地点名称").max(120, "地点名称最多 120 字"),
  category: optionalText(80, "图标分类过长").optional(),
  note: optionalText(1000, "备注最多 1000 字"),
  kind: z.enum(PLACE_KINDS, "类型不正确").default("sight"),
  rating: optionalRating.default(null),
  price: optionalText(40, "价格最多 40 字").default(null),
});

export const placeDeleteSchema = z.object({
  id: z.uuid("地点编号不正确"),
  tripId: z.uuid("旅行编号不正确"),
});

export const placeMoveSchema = z.object({
  id: z.uuid("地点编号不正确"),
  tripId: z.uuid("旅行编号不正确"),
  direction: z.enum(["up", "down"]),
});

export const coordSystemLabel: Record<(typeof COORD_SYSTEMS)[number], string> = {
  gcj02: "GCJ-02",
  wgs84: "WGS84",
};

export const regionLabel: Record<MapRegion, string> = {
  cn: "中国大陆",
  intl: "海外",
};

/**
 * Picks which map adapter to render for a list of places.
 * Defaults to 'cn' when there are no places (or any CN place), and 'intl'
 * when every saved place is outside China.
 */
export function defaultMapRegionForPlaces(places: Pick<PlaceSummary, "region">[]): MapRegion {
  if (places.length > 0 && places.every((p) => p.region === "intl")) return "intl";
  return "cn";
}
