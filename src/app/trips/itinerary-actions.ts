"use server";

import { refresh } from "next/cache";
import { dbErrorMessage } from "@/lib/action-errors";
import { getActionContext } from "@/lib/auth";
import type { FormState } from "@/lib/form-state";
import {
  dayCreateSchema,
  dayDeleteSchema,
  dayUpdateSchema,
  itemCreateSchema,
  itemDeleteSchema,
  itemMoveSchema,
  routeDeleteSchema,
  routeFetchSchema,
} from "@/lib/itinerary";
import { getRoutingProvider } from "@/lib/maps/providers.server";
import type { DbPlaceRow } from "@/lib/maps/types";

const EXPIRED: FormState = { message: "登录已过期，请重新登录。" };

export async function addTripDay(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = dayCreateSchema.safeParse({
    tripId: formData.get("tripId"),
    tripDate: formData.get("tripDate") ?? "",
    title: formData.get("title") ?? "",
    summary: formData.get("summary") ?? "",
  });
  if (!parsed.success) {
    return { message: parsed.error.issues[0]?.message ?? "参数不正确。" };
  }

  const ctx = await getActionContext();
  if (!ctx) return EXPIRED;

  const { data: last } = await ctx.supabase
    .from("trip_days")
    .select("day_index")
    .eq("trip_id", parsed.data.tripId)
    .order("day_index", { ascending: false })
    .limit(1)
    .maybeSingle<{ day_index: number }>();

  const nextIndex = last ? last.day_index + 1 : 1;
  const { error } = await ctx.supabase.from("trip_days").insert({
    trip_id: parsed.data.tripId,
    day_index: nextIndex,
    trip_date: parsed.data.tripDate,
    title: parsed.data.title,
    summary: parsed.data.summary,
  });
  if (error) return { message: dbErrorMessage(error) };

  refresh();
  return { ok: true, message: `已添加第 ${nextIndex} 天。` };
}

export async function updateTripDay(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = dayUpdateSchema.safeParse({
    id: formData.get("id"),
    tripId: formData.get("tripId"),
    tripDate: formData.get("tripDate") ?? "",
    title: formData.get("title") ?? "",
    summary: formData.get("summary") ?? "",
  });
  if (!parsed.success) {
    return { message: parsed.error.issues[0]?.message ?? "参数不正确。" };
  }

  const ctx = await getActionContext();
  if (!ctx) return EXPIRED;

  const { data, error } = await ctx.supabase
    .from("trip_days")
    .update({
      trip_date: parsed.data.tripDate,
      title: parsed.data.title,
      summary: parsed.data.summary,
    })
    .eq("id", parsed.data.id)
    .eq("trip_id", parsed.data.tripId)
    .select("id");
  if (error) return { message: dbErrorMessage(error) };
  if (!data?.length) return { message: "没有找到这一天，或你没有编辑权限。" };

  refresh();
  return { ok: true, message: "已保存当日信息。" };
}

export async function deleteTripDay(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = dayDeleteSchema.safeParse({
    id: formData.get("id"),
    tripId: formData.get("tripId"),
  });
  if (!parsed.success) return { message: "参数不正确。" };

  const ctx = await getActionContext();
  if (!ctx) return EXPIRED;

  const { data, error } = await ctx.supabase
    .from("trip_days")
    .delete()
    .eq("id", parsed.data.id)
    .eq("trip_id", parsed.data.tripId)
    .select("id");
  if (error) return { message: dbErrorMessage(error) };
  if (!data?.length) return { message: "没有找到这一天，或你没有删除权限。" };

  // Compact remaining day_index values sequentially (ascending avoids unique collisions).
  const { data: rest } = await ctx.supabase
    .from("trip_days")
    .select("id, day_index")
    .eq("trip_id", parsed.data.tripId)
    .order("day_index", { ascending: true });
  for (let i = 0; i < (rest ?? []).length; i++) {
    const row = rest![i];
    if (row.day_index !== i + 1) {
      await ctx.supabase
        .from("trip_days")
        .update({ day_index: i + 1 })
        .eq("id", row.id)
        .eq("trip_id", parsed.data.tripId);
    }
  }

  refresh();
  return { ok: true, message: "已删除这一天。" };
}

export async function addItineraryItem(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = itemCreateSchema.safeParse({
    tripId: formData.get("tripId"),
    dayId: formData.get("dayId"),
    placeId: formData.get("placeId") ?? "",
    title: formData.get("title") ?? "",
    startTime: formData.get("startTime") ?? "",
    durationMinutes: formData.get("durationMinutes") ?? "",
    note: formData.get("note") ?? "",
  });
  if (!parsed.success) {
    return { message: parsed.error.issues[0]?.message ?? "行程内容不正确。" };
  }

  const ctx = await getActionContext();
  if (!ctx) return EXPIRED;

  const { data: last } = await ctx.supabase
    .from("itinerary_items")
    .select("sort_order")
    .eq("day_id", parsed.data.dayId)
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle<{ sort_order: number }>();

  const nextOrder = last ? last.sort_order + 1 : 0;
  const { error } = await ctx.supabase.from("itinerary_items").insert({
    trip_id: parsed.data.tripId,
    day_id: parsed.data.dayId,
    place_id: parsed.data.placeId,
    title: parsed.data.title,
    start_time: parsed.data.startTime,
    duration_minutes: parsed.data.durationMinutes,
    note: parsed.data.note,
    sort_order: nextOrder,
  });
  if (error) return { message: dbErrorMessage(error) };

  refresh();
  return { ok: true, message: `已添加「${parsed.data.title}」。` };
}

export async function deleteItineraryItem(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = itemDeleteSchema.safeParse({
    id: formData.get("id"),
    tripId: formData.get("tripId"),
  });
  if (!parsed.success) return { message: "参数不正确。" };

  const ctx = await getActionContext();
  if (!ctx) return EXPIRED;

  const { data, error } = await ctx.supabase
    .from("itinerary_items")
    .delete()
    .eq("id", parsed.data.id)
    .eq("trip_id", parsed.data.tripId)
    .select("id");
  if (error) return { message: dbErrorMessage(error) };
  if (!data?.length) return { message: "没有找到这条行程，或你没有删除权限。" };

  refresh();
  return { ok: true };
}

export async function moveItineraryItem(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = itemMoveSchema.safeParse({
    id: formData.get("id"),
    dayId: formData.get("dayId"),
    tripId: formData.get("tripId"),
    direction: formData.get("direction"),
  });
  if (!parsed.success) return { message: "参数不正确。" };

  const ctx = await getActionContext();
  if (!ctx) return EXPIRED;

  const { data: list, error } = await ctx.supabase
    .from("itinerary_items")
    .select("id")
    .eq("day_id", parsed.data.dayId)
    .eq("trip_id", parsed.data.tripId)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });
  if (error || !list) return { message: dbErrorMessage(error) };

  const idx = list.findIndex((item) => item.id === parsed.data.id);
  const swapIdx = parsed.data.direction === "up" ? idx - 1 : idx + 1;
  if (idx < 0 || swapIdx < 0 || swapIdx >= list.length) return { ok: true };

  const reordered = [...list];
  [reordered[idx], reordered[swapIdx]] = [reordered[swapIdx], reordered[idx]];

  for (let i = 0; i < reordered.length; i++) {
    const { error: uErr } = await ctx.supabase
      .from("itinerary_items")
      .update({ sort_order: i })
      .eq("id", reordered[i].id)
      .eq("trip_id", parsed.data.tripId);
    if (uErr) return { message: dbErrorMessage(uErr) };
  }

  refresh();
  return { ok: true };
}

/**
 * Fetches a real route from the configured routing provider and saves it to
 * `public.trip_routes`. Never fabricates or stores estimated distances/times.
 */
export async function fetchTripRoute(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = routeFetchSchema.safeParse({
    tripId: formData.get("tripId"),
    dayId: formData.get("dayId") ?? "",
    fromPlaceId: formData.get("fromPlaceId"),
    toPlaceId: formData.get("toPlaceId"),
    mode: formData.get("mode") ?? "driving",
  });
  if (!parsed.success) {
    return { message: parsed.error.issues[0]?.message ?? "路线参数不正确。" };
  }

  const ctx = await getActionContext();
  if (!ctx) return EXPIRED;

  const { tripId, dayId, fromPlaceId, toPlaceId, mode } = parsed.data;
  const { data: placeRows, error: pErr } = await ctx.supabase
    .from("places")
    .select("id, name, address, lng, lat, coord_system, region, provider, provider_place_id, category, note, sort_order")
    .eq("trip_id", tripId)
    .in("id", [fromPlaceId, toPlaceId]);
  if (pErr) return { message: dbErrorMessage(pErr) };

  const from = (placeRows as DbPlaceRow[] | null)?.find((p) => p.id === fromPlaceId);
  const to = (placeRows as DbPlaceRow[] | null)?.find((p) => p.id === toPlaceId);
  if (!from || !to) return { message: "找不到对应的起点或终点。" };

  const region = from.region === "intl" && to.region === "intl" ? "intl" : "cn";
  const provider = getRoutingProvider(region);
  if (!provider) {
    return {
      message:
        region === "intl"
          ? "海外路线规划服务尚未配置，可直接使用下方的手机地图导航链接。"
          : "站点尚未配置高德 Web 服务 Key，暂无法获取路线，请使用手机地图导航链接。",
    };
  }

  let routeResult;
  try {
    routeResult = await provider.route({
      origin: { lng: Number(from.lng), lat: Number(from.lat), coordSystem: from.coord_system },
      destination: { lng: Number(to.lng), lat: Number(to.lat), coordSystem: to.coord_system },
      mode,
    });
  } catch {
    return { message: "路线服务暂时不可用，请稍后再试或直接使用手机地图导航。" };
  }

  if (!routeResult) {
    return {
      message: "未能获取到该方式的真实路线（可能距离过远或无公交方案），建议切换出行方式或直接打开手机地图导航。",
    };
  }

  const { error: saveErr } = await ctx.supabase.from("trip_routes").upsert(
    {
      trip_id: tripId,
      day_id: dayId,
      from_place_id: fromPlaceId,
      to_place_id: toPlaceId,
      mode,
      provider: routeResult.provider,
      distance_meters: routeResult.distanceMeters,
      duration_seconds: routeResult.durationSeconds,
      polyline: routeResult.polyline,
      coord_system: routeResult.coordSystem,
    },
    { onConflict: "trip_id,from_place_id,to_place_id,mode" },
  );
  if (saveErr) return { message: dbErrorMessage(saveErr) };

  refresh();
  return { ok: true, message: "已保存真实路线。" };
}

export async function deleteTripRoute(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = routeDeleteSchema.safeParse({
    id: formData.get("id"),
    tripId: formData.get("tripId"),
  });
  if (!parsed.success) return { message: "参数不正确。" };

  const ctx = await getActionContext();
  if (!ctx) return EXPIRED;

  const { error } = await ctx.supabase
    .from("trip_routes")
    .delete()
    .eq("id", parsed.data.id)
    .eq("trip_id", parsed.data.tripId);
  if (error) return { message: dbErrorMessage(error) };

  refresh();
  return { ok: true };
}
