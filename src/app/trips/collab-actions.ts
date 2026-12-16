"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { dbErrorMessage } from "@/lib/action-errors";
import { getActionContext } from "@/lib/auth";
import { isCardTokenFormat } from "@/lib/cards";
import { publicEnv } from "@/lib/env";
import type { FormState } from "@/lib/form-state";
import {
  inviteCreateSchema,
  inviteDeleteSchema,
  inviteUrl,
  memberRemoveSchema,
  memberUpdateSchema,
  shareUrl,
} from "@/lib/phase6";
import { uuidSchema } from "@/lib/trips";

const EXPIRED: FormState = { message: "登录已过期，请重新登录。" };

export async function issueShareLink(_prev: FormState, formData: FormData): Promise<FormState> {
  const tripId = uuidSchema.safeParse(formData.get("tripId"));
  if (!tripId.success) return { message: "参数不正确。" };

  const ctx = await getActionContext();
  if (!ctx) return EXPIRED;

  const { data: token, error } = await ctx.supabase.rpc("create_share_link", {
    p_trip_id: tripId.data,
  });
  if (error || typeof token !== "string") return { message: dbErrorMessage(error) };

  refresh();
  return {
    ok: true,
    message: "已生成新的分享链接（只显示这一次，旧链接已失效）。",
    shareUrl: shareUrl(publicEnv().siteUrl, token),
  };
}

export async function revokeShareLink(_prev: FormState, formData: FormData): Promise<FormState> {
  const tripId = uuidSchema.safeParse(formData.get("tripId"));
  if (!tripId.success) return { message: "参数不正确。" };

  const ctx = await getActionContext();
  if (!ctx) return EXPIRED;

  const { error } = await ctx.supabase.rpc("revoke_share_link", {
    p_trip_id: tripId.data,
  });
  if (error) return { message: dbErrorMessage(error) };

  refresh();
  return { ok: true, message: "已关闭分享链接。" };
}

export async function createInvitation(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = inviteCreateSchema.safeParse({
    tripId: formData.get("tripId"),
    role: formData.get("role") ?? "editor",
    note: formData.get("note") ?? "",
  });
  if (!parsed.success) {
    return { message: parsed.error.issues[0]?.message ?? "参数不正确。" };
  }

  const ctx = await getActionContext();
  if (!ctx) return EXPIRED;

  const { data, error } = await ctx.supabase.rpc("create_trip_invitation", {
    p_trip_id: parsed.data.tripId,
    p_role: parsed.data.role,
    p_note: parsed.data.note,
  });
  const row = Array.isArray(data) ? data[0] : data;
  if (error || !row?.token) return { message: dbErrorMessage(error) };

  refresh();
  return {
    ok: true,
    message: "已生成一次性协作邀请链接（7 天有效，对方接受后自动作废）。",
    inviteUrl: inviteUrl(publicEnv().siteUrl, row.token),
  };
}

export async function revokeInvitation(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = inviteDeleteSchema.safeParse({
    id: formData.get("id"),
    tripId: formData.get("tripId"),
  });
  if (!parsed.success) return { message: "参数不正确。" };

  const ctx = await getActionContext();
  if (!ctx) return EXPIRED;

  const { error } = await ctx.supabase
    .from("trip_invitations")
    .delete()
    .eq("id", parsed.data.id)
    .eq("trip_id", parsed.data.tripId);
  if (error) return { message: dbErrorMessage(error) };

  refresh();
  return { ok: true, message: "已撤销邀请链接。" };
}

export async function updateMemberRole(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = memberUpdateSchema.safeParse({
    tripId: formData.get("tripId"),
    userId: formData.get("userId"),
    role: formData.get("role"),
  });
  if (!parsed.success) return { message: "参数不正确。" };

  const ctx = await getActionContext();
  if (!ctx) return EXPIRED;

  const { error } = await ctx.supabase
    .from("trip_members")
    .update({ role: parsed.data.role })
    .eq("trip_id", parsed.data.tripId)
    .eq("user_id", parsed.data.userId);
  if (error) return { message: dbErrorMessage(error) };

  refresh();
  return { ok: true, message: "已更新成员权限。" };
}

export async function removeMember(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = memberRemoveSchema.safeParse({
    tripId: formData.get("tripId"),
    userId: formData.get("userId"),
  });
  if (!parsed.success) return { message: "参数不正确。" };

  const ctx = await getActionContext();
  if (!ctx) return EXPIRED;

  const { error } = await ctx.supabase
    .from("trip_members")
    .delete()
    .eq("trip_id", parsed.data.tripId)
    .eq("user_id", parsed.data.userId);
  if (error) return { message: dbErrorMessage(error) };

  if (parsed.data.userId === ctx.user.id) {
    redirect("/trips");
  }

  refresh();
  return { ok: true, message: "已移除协作者。" };
}

export async function acceptInvitation(_prev: FormState, formData: FormData): Promise<FormState> {
  const token = formData.get("token");
  if (!isCardTokenFormat(token)) {
    return { message: "邀请链接无效或格式不正确。" };
  }

  const ctx = await getActionContext();
  if (!ctx) return EXPIRED;

  const { data: tripId, error } = await ctx.supabase.rpc("accept_trip_invitation", {
    p_token: token,
  });
  if (error || typeof tripId !== "string") {
    if (error?.code === "P0001") return { message: "这条邀请链接已过期，请让旅行拥有者重新生成。" };
    if (error?.code === "P0002") return { message: "邀请链接不存在或已被使用。" };
    return { message: dbErrorMessage(error) };
  }

  redirect(`/trips/${tripId}?joined=1`);
}
