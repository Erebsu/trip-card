"use server";

import { randomUUID } from "node:crypto";
import { refresh } from "next/cache";
import { dbErrorMessage } from "@/lib/action-errors";
import { getActionContext } from "@/lib/auth";
import type { FormState } from "@/lib/form-state";
import {
  coverPhotoSchema,
  journalCreateSchema,
  journalDeleteSchema,
  journalUpdateSchema,
  PHOTO_MAX_BYTES,
  PHOTO_MIME_EXT,
  photoDeleteSchema,
  photoMetaSchema,
} from "@/lib/phase6";

const EXPIRED: FormState = { message: "登录已过期，请重新登录。" };

export async function uploadTripPhoto(_prev: FormState, formData: FormData): Promise<FormState> {
  const file = formData.get("photo");
  if (!(file instanceof File) || file.size === 0) {
    return { message: "请选择一张照片。" };
  }
  const ext = PHOTO_MIME_EXT[file.type];
  if (!ext) return { message: "只支持 JPG、PNG 或 WebP 格式的照片。" };
  if (file.size > PHOTO_MAX_BYTES) return { message: "单张照片不能超过 5 MB。" };

  const meta = photoMetaSchema.safeParse({
    tripId: formData.get("tripId"),
    dayId: formData.get("dayId") ?? "",
    placeId: formData.get("placeId") ?? "",
    caption: formData.get("caption") ?? "",
    takenAt: formData.get("takenAt") ?? "",
  });
  if (!meta.success) {
    return { message: meta.error.issues[0]?.message ?? "照片信息不正确。" };
  }

  const ctx = await getActionContext();
  if (!ctx) return EXPIRED;

  const { tripId, dayId, placeId, caption, takenAt } = meta.data;
  const storagePath = `${tripId}/${randomUUID()}.${ext}`;

  const { error: upErr } = await ctx.supabase.storage
    .from("trip-media")
    .upload(storagePath, file, { contentType: file.type, upsert: false });
  if (upErr) {
    return { message: "照片上传失败（请确认已在 Supabase 执行 trip-media 存储桶迁移）。" };
  }

  const { data: last } = await ctx.supabase
    .from("photos")
    .select("sort_order")
    .eq("trip_id", tripId)
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle<{ sort_order: number }>();

  const nextOrder = last ? last.sort_order + 1 : 0;
  const { error: dbErr } = await ctx.supabase.from("photos").insert({
    trip_id: tripId,
    day_id: dayId,
    place_id: placeId,
    storage_path: storagePath,
    caption,
    taken_at: takenAt,
    sort_order: nextOrder,
  });

  if (dbErr) {
    await ctx.supabase.storage.from("trip-media").remove([storagePath]);
    return { message: dbErrorMessage(dbErr) };
  }

  refresh();
  return { ok: true, message: "照片已上传到旅途相册。" };
}

export async function deleteTripPhoto(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = photoDeleteSchema.safeParse({
    id: formData.get("id"),
    tripId: formData.get("tripId"),
  });
  if (!parsed.success) return { message: "参数不正确。" };

  const ctx = await getActionContext();
  if (!ctx) return EXPIRED;

  const { data: deleted, error } = await ctx.supabase
    .from("photos")
    .delete()
    .eq("id", parsed.data.id)
    .eq("trip_id", parsed.data.tripId)
    .select("storage_path")
    .maybeSingle<{ storage_path: string }>();
  if (error) return { message: dbErrorMessage(error) };
  if (!deleted) return { message: "没有找到这张照片，或你没有删除权限。" };

  await ctx.supabase.storage.from("trip-media").remove([deleted.storage_path]);

  // If this photo was used as the trip cover, reset cover_path to null.
  await ctx.supabase
    .from("trips")
    .update({ cover_path: null })
    .eq("id", parsed.data.tripId)
    .eq("cover_path", deleted.storage_path);

  refresh();
  return { ok: true, message: "已删除照片。" };
}

export async function setTripCoverPhoto(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = coverPhotoSchema.safeParse({
    tripId: formData.get("tripId"),
    storagePath: formData.get("storagePath") ?? "",
  });
  if (!parsed.success) return { message: "参数不正确。" };

  const ctx = await getActionContext();
  if (!ctx) return EXPIRED;

  if (parsed.data.storagePath && !parsed.data.storagePath.startsWith(`${parsed.data.tripId}/`)) {
    return { message: "只能选择本段旅行相册中的照片作为封面。" };
  }

  const { data, error } = await ctx.supabase
    .from("trips")
    .update({ cover_path: parsed.data.storagePath })
    .eq("id", parsed.data.tripId)
    .select("id");
  if (error) return { message: dbErrorMessage(error) };
  if (!data?.length) return { message: "没有编辑权限。" };

  refresh();
  return {
    ok: true,
    message: parsed.data.storagePath ? "已设为明信片实景封面。" : "已恢复为插画风景封面。",
  };
}

export async function addJournalEntry(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = journalCreateSchema.safeParse({
    tripId: formData.get("tripId"),
    dayId: formData.get("dayId") ?? "",
    placeId: formData.get("placeId") ?? "",
    title: formData.get("title") ?? "",
    body: formData.get("body") ?? "",
  });
  if (!parsed.success) {
    return { message: parsed.error.issues[0]?.message ?? "手记内容不正确。" };
  }

  const ctx = await getActionContext();
  if (!ctx) return EXPIRED;

  const { error } = await ctx.supabase.from("journal_entries").insert({
    trip_id: parsed.data.tripId,
    day_id: parsed.data.dayId,
    place_id: parsed.data.placeId,
    title: parsed.data.title,
    body: parsed.data.body,
  });
  if (error) return { message: dbErrorMessage(error) };

  refresh();
  return { ok: true, message: "已添加旅途手记。" };
}

export async function updateJournalEntry(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = journalUpdateSchema.safeParse({
    id: formData.get("id"),
    tripId: formData.get("tripId"),
    title: formData.get("title") ?? "",
    body: formData.get("body") ?? "",
  });
  if (!parsed.success) {
    return { message: parsed.error.issues[0]?.message ?? "手记内容不正确。" };
  }

  const ctx = await getActionContext();
  if (!ctx) return EXPIRED;

  const { data, error } = await ctx.supabase
    .from("journal_entries")
    .update({ title: parsed.data.title, body: parsed.data.body })
    .eq("id", parsed.data.id)
    .eq("trip_id", parsed.data.tripId)
    .select("id");
  if (error) return { message: dbErrorMessage(error) };
  if (!data?.length) return { message: "没有找到这篇手记，或你没有编辑权限。" };

  refresh();
  return { ok: true, message: "已保存手记。" };
}

export async function deleteJournalEntry(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = journalDeleteSchema.safeParse({
    id: formData.get("id"),
    tripId: formData.get("tripId"),
  });
  if (!parsed.success) return { message: "参数不正确。" };

  const ctx = await getActionContext();
  if (!ctx) return EXPIRED;

  const { data, error } = await ctx.supabase
    .from("journal_entries")
    .delete()
    .eq("id", parsed.data.id)
    .eq("trip_id", parsed.data.tripId)
    .select("id");
  if (error) return { message: dbErrorMessage(error) };
  if (!data?.length) return { message: "没有找到这篇手记，或你没有删除权限。" };

  refresh();
  return { ok: true };
}
