"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getActionContext } from "@/lib/auth";
import { dbErrorMessage } from "@/lib/action-errors";
import { cardNameSchema, cardUrl, isCardTokenFormat } from "@/lib/cards";
import { publicEnv } from "@/lib/env";
import type { FormState } from "@/lib/form-state";
import { uuidSchema } from "@/lib/trips";

const EXPIRED: FormState = { message: "登录已过期，请重新登录。" };
const BAD_ID: FormState = { message: "参数不正确。" };

/** Issues a new card. The clear-text URL is returned once and never stored. */
export async function createCard(_prev: FormState, formData: FormData): Promise<FormState> {
  const name = cardNameSchema.safeParse(formData.get("name") ?? "");
  if (!name.success) return { fieldErrors: { name: [name.error.issues[0].message] } };

  const ctx = await getActionContext();
  if (!ctx) return EXPIRED;

  const { data, error } = await ctx.supabase.rpc("create_card", { p_card_name: name.data });
  const row = Array.isArray(data) ? data[0] : data;
  if (error || !row?.token) return { message: dbErrorMessage(error) };

  refresh();
  return {
    ok: true,
    message: "卡片已创建。把下面的链接写进 NFC 卡。",
    cardUrl: cardUrl(publicEnv().siteUrl, row.token),
  };
}

const updateSchema = z.object({
  id: uuidSchema,
  name: cardNameSchema,
  tripId: z.union([z.literal(""), uuidSchema]).transform((v) => (v === "" ? null : v)),
  visibility: z.enum(["public", "private"]),
});

/** Name, bound trip and visibility. RLS only allows trips the owner can edit. */
export async function updateCard(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = updateSchema.safeParse({
    id: formData.get("id"),
    name: formData.get("name") ?? "",
    tripId: formData.get("tripId") ?? "",
    visibility: formData.get("visibility"),
  });
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors };

  const ctx = await getActionContext();
  if (!ctx) return EXPIRED;

  const { data, error } = await ctx.supabase
    .from("cards")
    .update({
      card_name: parsed.data.name,
      active_trip_id: parsed.data.tripId,
      visibility: parsed.data.visibility,
    })
    .eq("id", parsed.data.id)
    .select("id");
  if (error) {
    // The cards_update WITH CHECK rejects trips the user can't edit.
    if (error.code === "42501") return { fieldErrors: { tripId: ["你不能把卡片绑定到这个旅行。"] } };
    return { message: dbErrorMessage(error) };
  }
  if (!data?.length) return { message: "没有找到这张卡。" };

  refresh();
  return { ok: true, message: "已保存。碰卡就能看到新内容，不需要重写卡片。" };
}

const statusSchema = z.object({ id: uuidSchema, status: z.enum(["active", "lost", "revoked"]) });

export async function setCardStatus(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = statusSchema.safeParse({ id: formData.get("id"), status: formData.get("status") });
  if (!parsed.success) return BAD_ID;

  const ctx = await getActionContext();
  if (!ctx) return EXPIRED;

  const { error } = await ctx.supabase.rpc("set_card_status", {
    p_card_id: parsed.data.id,
    p_status: parsed.data.status,
  });
  if (error) return { message: dbErrorMessage(error) };

  refresh();
  return {
    ok: true,
    message:
      parsed.data.status === "lost"
        ? "已挂失。别人碰这张卡只会看到“已挂失”。如果担心链接被抄走，可以再“换码”。"
        : parsed.data.status === "revoked"
          ? "已停用。"
          : "卡片已恢复正常。",
  };
}

/** New token, old URL dies immediately. The tag must be rewritten. */
export async function rotateCard(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = uuidSchema.safeParse(formData.get("id"));
  if (!id.success) return BAD_ID;

  const ctx = await getActionContext();
  if (!ctx) return EXPIRED;

  const { data: token, error } = await ctx.supabase.rpc("rotate_card_token", { p_card_id: id.data });
  if (error || typeof token !== "string") return { message: dbErrorMessage(error) };

  refresh();
  return {
    ok: true,
    message: "已换码，旧链接立即失效。请把新链接重新写进卡片。",
    cardUrl: cardUrl(publicEnv().siteUrl, token),
  };
}

/** Gives up ownership; whoever holds the card can claim it. */
export async function releaseCard(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = uuidSchema.safeParse(formData.get("id"));
  if (!id.success) return BAD_ID;

  const ctx = await getActionContext();
  if (!ctx) return EXPIRED;

  const { error } = await ctx.supabase.rpc("release_card", { p_card_id: id.data });
  if (error) return { message: dbErrorMessage(error) };

  redirect("/cards?released=1");
}

export async function deleteCard(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = uuidSchema.safeParse(formData.get("id"));
  if (!id.success) return BAD_ID;

  const ctx = await getActionContext();
  if (!ctx) return EXPIRED;

  const { data, error } = await ctx.supabase.from("cards").delete().eq("id", id.data).select("id");
  if (error) return { message: dbErrorMessage(error) };
  if (!data?.length) return { message: "没有找到这张卡。" };

  redirect("/cards?deleted=1");
}

/** Claims an unclaimed card from its URL (possession of the physical tag). */
export async function claimCard(_prev: FormState, formData: FormData): Promise<FormState> {
  const token = formData.get("token");
  if (!isCardTokenFormat(token)) return { message: "这不是有效的卡片链接。" };

  const ctx = await getActionContext();
  if (!ctx) return EXPIRED;

  const { data: cardId, error } = await ctx.supabase.rpc("claim_card", { p_token: token });
  if (error) {
    if (error.code === "P0002") return { message: "这张卡已经被认领了。" };
    return { message: dbErrorMessage(error) };
  }

  redirect(`/cards/${cardId}?claimed=1`);
}
