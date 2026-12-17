"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { dbErrorMessage } from "@/lib/action-errors";
import { getActionContext } from "@/lib/auth";
import type { FormState } from "@/lib/form-state";
import {
  placeCreateSchema,
  placeDeleteSchema,
  placeMoveSchema,
  placeUpdateNoteSchema,
} from "@/lib/maps/places";
import { inferPlaceKind } from "@/lib/maps/types";

const EXPIRED: FormState = { message: "登录已过期，请重新登录。" };

export async function addPlace(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = placeCreateSchema.safeParse({
    tripId: formData.get("tripId"),
    name: formData.get("name") ?? "",
    address: formData.get("address") ?? "",
    lng: formData.get("lng"),
    lat: formData.get("lat"),
    coordSystem: formData.get("coordSystem") ?? "gcj02",
    region: formData.get("region") ?? "cn",
    provider: formData.get("provider") ?? "manual",
    providerPlaceId: formData.get("providerPlaceId") ?? "",
    category: formData.get("category") ?? "",
    note: formData.get("note") ?? "",
    kind: formData.get("kind") ?? undefined,
  });
  if (!parsed.success) {
    return {
      message: parsed.error.issues[0]?.message ?? "地点信息不正确。",
      fieldErrors: z.flattenError(parsed.error).fieldErrors,
    };
  }

  const ctx = await getActionContext();
  if (!ctx) return EXPIRED;

  const p = parsed.data;
  const { data: last } = await ctx.supabase
    .from("places")
    .select("sort_order")
    .eq("trip_id", p.tripId)
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle<{ sort_order: number }>();

  const nextOrder = last ? last.sort_order + 1 : 0;

  const { error } = await ctx.supabase.from("places").insert({
    trip_id: p.tripId,
    name: p.name,
    address: p.address,
    lng: p.lng,
    lat: p.lat,
    coord_system: p.coordSystem,
    region: p.region,
    provider: p.provider,
    provider_place_id: p.providerPlaceId,
    category: p.category,
    note: p.note,
    sort_order: nextOrder,
    kind: p.kind ?? inferPlaceKind(p.name, p.category),
  });
  if (error) return { message: dbErrorMessage(error) };

  refresh();
  return { ok: true, message: `已添加「${p.name}」。` };
}

export async function updatePlace(_prev: FormState, formData: FormData): Promise<FormState> {
  const rawCategory = formData.get("category");
  const parsed = placeUpdateNoteSchema.safeParse({
    id: formData.get("id"),
    tripId: formData.get("tripId"),
    name: formData.get("name") ?? "",
    category: rawCategory === null ? undefined : String(rawCategory),
    note: formData.get("note") ?? "",
    kind: formData.get("kind") ?? "sight",
    rating: formData.get("rating") ?? "",
    price: formData.get("price") ?? "",
  });
  if (!parsed.success) {
    return {
      message: parsed.error.issues[0]?.message ?? "参数不正确。",
      fieldErrors: z.flattenError(parsed.error).fieldErrors,
    };
  }

  const ctx = await getActionContext();
  if (!ctx) return EXPIRED;

  // Rating and price only mean something for meals and stays.
  const isRecord = parsed.data.kind !== "sight";
  const { data, error } = await ctx.supabase
    .from("places")
    .update({
      name: parsed.data.name,
      note: parsed.data.note,
      kind: parsed.data.kind,
      rating: isRecord ? parsed.data.rating : null,
      price: isRecord ? parsed.data.price : null,
      ...(parsed.data.category !== undefined ? { category: parsed.data.category } : {}),
    })
    .eq("id", parsed.data.id)
    .eq("trip_id", parsed.data.tripId)
    .select("id");
  if (error) return { message: dbErrorMessage(error) };
  if (!data?.length) return { message: "没有找到这个地点，或你没有编辑权限。" };

  refresh();
  return { ok: true, message: "已保存地点修改。" };
}

export async function deletePlace(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = placeDeleteSchema.safeParse({
    id: formData.get("id"),
    tripId: formData.get("tripId"),
  });
  if (!parsed.success) return { message: "参数不正确。" };

  const ctx = await getActionContext();
  if (!ctx) return EXPIRED;

  const { data, error } = await ctx.supabase
    .from("places")
    .delete()
    .eq("id", parsed.data.id)
    .eq("trip_id", parsed.data.tripId)
    .select("id");
  if (error) return { message: dbErrorMessage(error) };
  if (!data?.length) return { message: "没有找到这个地点，或你没有删除权限。" };

  refresh();
  return { ok: true, message: "已移除地点。" };
}

export async function movePlace(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = placeMoveSchema.safeParse({
    id: formData.get("id"),
    tripId: formData.get("tripId"),
    direction: formData.get("direction"),
  });
  if (!parsed.success) return { message: "参数不正确。" };

  const ctx = await getActionContext();
  if (!ctx) return EXPIRED;

  const { data: list, error } = await ctx.supabase
    .from("places")
    .select("id")
    .eq("trip_id", parsed.data.tripId)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });
  if (error || !list) return { message: dbErrorMessage(error) };

  const idx = list.findIndex((item) => item.id === parsed.data.id);
  const swapIdx = parsed.data.direction === "up" ? idx - 1 : idx + 1;
  if (idx < 0 || swapIdx < 0 || swapIdx >= list.length) {
    return { ok: true };
  }

  const reordered = [...list];
  [reordered[idx], reordered[swapIdx]] = [reordered[swapIdx], reordered[idx]];

  for (let i = 0; i < reordered.length; i++) {
    const { error: uErr } = await ctx.supabase
      .from("places")
      .update({ sort_order: i })
      .eq("id", reordered[i].id)
      .eq("trip_id", parsed.data.tripId);
    if (uErr) return { message: dbErrorMessage(uErr) };
  }

  refresh();
  return { ok: true };
}
