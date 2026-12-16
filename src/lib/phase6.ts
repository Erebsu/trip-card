import { z } from "zod";
import { publicStorageUrl } from "./storage";

export const PHOTO_MIME_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export const PHOTO_MAX_BYTES = 5 * 1024 * 1024;

export type PhotoSummary = {
  id: string;
  dayId: string | null;
  placeId: string | null;
  storagePath: string;
  url: string | null;
  caption: string | null;
  takenAt: string | null;
  sortOrder: number;
};

export type DbPhotoRow = {
  id: string;
  day_id: string | null;
  place_id: string | null;
  storage_path: string;
  caption: string | null;
  taken_at: string | null;
  sort_order: number;
};

export function fromDbPhoto(row: DbPhotoRow): PhotoSummary {
  return {
    id: row.id,
    dayId: row.day_id,
    placeId: row.place_id,
    storagePath: row.storage_path,
    url: publicStorageUrl("trip-media", row.storage_path),
    caption: row.caption,
    takenAt: row.taken_at,
    sortOrder: row.sort_order,
  };
}

export type JournalEntrySummary = {
  id: string;
  dayId: string | null;
  placeId: string | null;
  title: string | null;
  body: string;
  createdAt: string;
};

export type DbJournalEntryRow = {
  id: string;
  day_id: string | null;
  place_id: string | null;
  title: string | null;
  body: string;
  created_at: string;
};

export function fromDbJournalEntry(row: DbJournalEntryRow): JournalEntrySummary {
  return {
    id: row.id,
    dayId: row.day_id,
    placeId: row.place_id,
    title: row.title,
    body: row.body,
    createdAt: row.created_at,
  };
}

export function shareUrl(siteUrl: string, token: string): string {
  return `${siteUrl.replace(/\/+$/, "")}/s/${token}`;
}

export function inviteUrl(siteUrl: string, token: string): string {
  return `${siteUrl.replace(/\/+$/, "")}/invite/${token}`;
}

const optionalText = (max: number, msg: string) =>
  z
    .string()
    .trim()
    .max(max, msg)
    .transform((v) => (v === "" ? null : v));

const optionalUuid = z
  .union([z.literal(""), z.uuid("编号格式不正确")])
  .transform((v) => (v === "" ? null : v));

const optionalDate = z
  .union([z.literal(""), z.iso.date("日期格式不正确")])
  .transform((v) => (v === "" ? null : v));

export const photoMetaSchema = z.object({
  tripId: z.uuid(),
  dayId: optionalUuid,
  placeId: optionalUuid,
  caption: optionalText(500, "照片说明最多 500 字"),
  takenAt: optionalDate,
});

export const photoDeleteSchema = z.object({
  id: z.uuid(),
  tripId: z.uuid(),
});

export const coverPhotoSchema = z.object({
  tripId: z.uuid(),
  storagePath: z
    .string()
    .trim()
    .max(260)
    .transform((v) => (v === "" ? null : v)),
});

export const journalCreateSchema = z.object({
  tripId: z.uuid(),
  dayId: optionalUuid,
  placeId: optionalUuid,
  title: optionalText(120, "标题最多 120 字"),
  body: z.string().trim().min(1, "请填写手记内容").max(8000, "手记最多 8000 字"),
});

export const journalUpdateSchema = z.object({
  id: z.uuid(),
  tripId: z.uuid(),
  title: optionalText(120, "标题最多 120 字"),
  body: z.string().trim().min(1, "请填写手记内容").max(8000, "手记最多 8000 字"),
});

export const journalDeleteSchema = z.object({
  id: z.uuid(),
  tripId: z.uuid(),
});

export const inviteCreateSchema = z.object({
  tripId: z.uuid(),
  role: z.enum(["editor", "viewer"], "请选择协作角色"),
  note: optionalText(120, "备注最多 120 字"),
});

export const inviteDeleteSchema = z.object({
  id: z.uuid(),
  tripId: z.uuid(),
});

export const memberUpdateSchema = z.object({
  tripId: z.uuid(),
  userId: z.uuid(),
  role: z.enum(["editor", "viewer"]),
});

export const memberRemoveSchema = z.object({
  tripId: z.uuid(),
  userId: z.uuid(),
});
