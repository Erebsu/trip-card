import { z } from "zod";
import { ROUTE_MODES } from "./maps/types";

const optionalText = (max: number, msg: string) =>
  z
    .string()
    .trim()
    .max(max, msg)
    .transform((v) => (v === "" ? null : v));

const optionalDate = z
  .union([z.literal(""), z.iso.date("日期格式不正确")])
  .transform((v) => (v === "" ? null : v));

const optionalTime = z
  .union([
    z.literal(""),
    z.string().regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/, "时间格式应为 HH:MM，例如 09:30"),
  ])
  .transform((v) => (v === "" ? null : v));

const optionalDuration = z
  .union([z.literal(""), z.coerce.number().int("停留分钟数必须为整数").min(1, "至少 1 分钟").max(1440, "最多 1440 分钟")])
  .transform((v) => (v === "" ? null : v));

const optionalUuid = z
  .union([z.literal(""), z.uuid("编号格式不正确")])
  .transform((v) => (v === "" ? null : v));

export const dayCreateSchema = z.object({
  tripId: z.uuid(),
  tripDate: optionalDate,
  title: optionalText(120, "标题最多 120 字"),
  summary: optionalText(1000, "摘要最多 1000 字"),
});

export const dayUpdateSchema = z.object({
  id: z.uuid(),
  tripId: z.uuid(),
  tripDate: optionalDate,
  title: optionalText(120, "标题最多 120 字"),
  summary: optionalText(1000, "摘要最多 1000 字"),
});

export const dayDeleteSchema = z.object({
  id: z.uuid(),
  tripId: z.uuid(),
});

export const itemCreateSchema = z.object({
  tripId: z.uuid(),
  dayId: z.uuid(),
  placeId: optionalUuid,
  title: z.string().trim().min(1, "请填写行程名称").max(120, "名称最多 120 字"),
  startTime: optionalTime,
  durationMinutes: optionalDuration,
  note: optionalText(1000, "备注最多 1000 字"),
});

export const itemDeleteSchema = z.object({
  id: z.uuid(),
  tripId: z.uuid(),
});

export const itemMoveSchema = z.object({
  id: z.uuid(),
  dayId: z.uuid(),
  tripId: z.uuid(),
  direction: z.enum(["up", "down"]),
});

export const routeFetchSchema = z
  .object({
    tripId: z.uuid(),
    dayId: optionalUuid,
    fromPlaceId: z.uuid(),
    toPlaceId: z.uuid(),
    mode: z.enum(ROUTE_MODES, "出行方式不正确"),
  })
  .refine((v) => v.fromPlaceId !== v.toPlaceId, {
    message: "起点和终点不能是同一个地点",
  });

export const routeDeleteSchema = z.object({
  id: z.uuid(),
  tripId: z.uuid(),
});

/** Adds N calendar days to an ISO `YYYY-MM-DD` date string without timezone drift. */
export function addCalendarDays(isoDate: string | null, offsetDays: number): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return "";
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + offsetDays));
  return dt.toISOString().slice(0, 10);
}

export function formatDayDate(isoDate: string | null): string | null {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  const [y, m, d] = isoDate.split("-").map(Number);
  return `${y}年${m}月${d}日`;
}
