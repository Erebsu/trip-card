"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getActionContext } from "@/lib/auth";
import { dbErrorMessage } from "@/lib/action-errors";
import type { FormState } from "@/lib/form-state";
import { parseTripExtras, parseTripForm, uuidSchema, visibilitySchema } from "@/lib/trips";

const EXPIRED: FormState = { message: "登录已过期，请重新登录。" };
const BAD_ID: FormState = { message: "参数不正确。" };

export async function createTrip(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = parseTripForm(formData);
  const extras = parseTripExtras(formData);
  const visibility = visibilitySchema.safeParse(formData.get("visibility") ?? "private");
  if (!parsed.success || !extras.success || !visibility.success) {
    return {
      fieldErrors: {
        ...(parsed.success ? {} : z.flattenError(parsed.error).fieldErrors),
        ...(extras.success ? {} : z.flattenError(extras.error).fieldErrors),
        ...(visibility.success ? {} : { visibility: ["请选择可见范围"] }),
      },
    };
  }

  const ctx = await getActionContext();
  if (!ctx) return EXPIRED;

  // owner_id is filled in by the database from the session (auth.uid()).
  const t = parsed.data;
  const { data, error } = await ctx.supabase
    .from("trips")
    .insert({
      title: t.title,
      destination: t.destination,
      start_date: t.startDate,
      end_date: t.endDate,
      summary: t.summary,
      visibility: visibility.data,
      postcard_style: extras.data.postcardStyle,
      tags: extras.data.tags,
    })
    .select("id")
    .single();
  if (error || !data) return { message: dbErrorMessage(error) };

  redirect(`/trips/${data.id}?created=1`);
}

export async function updateTrip(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = uuidSchema.safeParse(formData.get("id"));
  if (!id.success) return BAD_ID;
  const parsed = parseTripForm(formData);
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors };
  const extras = parseTripExtras(formData);
  if (!extras.success) return { fieldErrors: z.flattenError(extras.error).fieldErrors };

  // Only owners see the visibility control; editors' forms don't send it and
  // the trips_guard trigger rejects it anyway.
  const rawVisibility = formData.get("visibility");
  const visibility = rawVisibility === null ? undefined : visibilitySchema.safeParse(rawVisibility);
  if (visibility && !visibility.success) return { fieldErrors: { visibility: ["请选择可见范围"] } };

  const ctx = await getActionContext();
  if (!ctx) return EXPIRED;

  const t = parsed.data;
  const { data, error } = await ctx.supabase
    .from("trips")
    .update({
      title: t.title,
      destination: t.destination,
      start_date: t.startDate,
      end_date: t.endDate,
      summary: t.summary,
      postcard_style: extras.data.postcardStyle,
      tags: extras.data.tags,
      ...(visibility ? { visibility: visibility.data } : {}),
    })
    .eq("id", id.data)
    .select("id");
  if (error) return { message: dbErrorMessage(error) };
  if (!data?.length) return { message: "没有找到这个旅行，或你没有编辑权限。" };

  refresh();
  return { ok: true, message: "已保存。" };
}

/**
 * Owner-only status change (also enforced by the trips_guard trigger).
 * Returns an error state, or null on success.
 */
async function changeStatus(
  formData: FormData,
  status: "active" | "archived" | "trashed",
): Promise<{ error: FormState } | { id: string }> {
  const id = uuidSchema.safeParse(formData.get("id"));
  if (!id.success) return { error: BAD_ID };

  const ctx = await getActionContext();
  if (!ctx) return { error: EXPIRED };

  const { data, error } = await ctx.supabase
    .from("trips")
    .update({ status })
    .eq("id", id.data)
    .eq("owner_id", ctx.user.id)
    .select("id");
  if (error) return { error: { message: dbErrorMessage(error) } };
  if (!data?.length) return { error: { message: "只有旅行的拥有者可以归档或删除。" } };
  return { id: id.data };
}

/** Archive or unarchive in place (the form stays on the page). */
export async function setArchived(_prev: FormState, formData: FormData): Promise<FormState> {
  const archived = formData.get("archived") === "1";
  const r = await changeStatus(formData, archived ? "archived" : "active");
  if ("error" in r) return r.error;
  refresh();
  return {
    ok: true,
    message: archived ? "已归档。归档的旅行仍然可以打开，卡片照常展示。" : "已取消归档。",
  };
}

/** Move to trash, then back to the list (with an undo notice). */
export async function trashTrip(_prev: FormState, formData: FormData): Promise<FormState> {
  const r = await changeStatus(formData, "trashed");
  if ("error" in r) return r.error;
  redirect(`/trips?trashed=${r.id}`);
}

export async function restoreTrip(_prev: FormState, formData: FormData): Promise<FormState> {
  const r = await changeStatus(formData, "active");
  if ("error" in r) return r.error;
  redirect(`/trips/${r.id}?restored=1`);
}

/** Permanent delete. Only from the trash, only by the owner. */
export async function deleteTrip(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = uuidSchema.safeParse(formData.get("id"));
  if (!id.success) return BAD_ID;

  const ctx = await getActionContext();
  if (!ctx) return EXPIRED;

  const { data, error } = await ctx.supabase
    .from("trips")
    .delete()
    .eq("id", id.data)
    .eq("owner_id", ctx.user.id)
    .eq("status", "trashed")
    .select("id");
  if (error) return { message: dbErrorMessage(error) };
  if (!data?.length) return { message: "只能永久删除回收站里你自己的旅行。" };

  redirect("/trips?view=trash");
}

export async function emptyTrash(): Promise<FormState> {
  const ctx = await getActionContext();
  if (!ctx) return EXPIRED;

  const { data, error } = await ctx.supabase
    .from("trips")
    .delete()
    .eq("owner_id", ctx.user.id)
    .eq("status", "trashed")
    .select("id");
  if (error) return { message: dbErrorMessage(error) };

  redirect(`/trips?view=trash&emptied=${data?.length ?? 0}`);
}
