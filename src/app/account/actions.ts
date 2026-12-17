"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { FormState } from "@/lib/form-state";
import { isPlaceholderEmail } from "@/lib/login-identity";

const AVATAR_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};
const AVATAR_MAX_BYTES = 2 * 1024 * 1024;

const profileSchema = z.object({
  displayName: z.string().trim().min(1, "昵称不能为空").max(60, "昵称最多 60 字"),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_]{3,30}$/, "3–30 位小写字母、数字或下划线")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  bio: z.string().trim().max(500, "简介最多 500 字").optional(),
});

export async function updateProfile(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = profileSchema.safeParse({
    displayName: formData.get("displayName"),
    username: formData.get("username") ?? "",
    bio: formData.get("bio") ?? "",
  });
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors };

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { message: "登录已过期，请重新登录。" };
  if (!parsed.data.username && isPlaceholderEmail(auth.user.email)) {
    return { fieldErrors: { username: ["你的账号用用户名登录，用户名不能清空"] } };
  }

  // RLS restricts this to the caller's own row; the id filter is for clarity.
  const { error } = await supabase
    .from("profiles")
    .update({
      display_name: parsed.data.displayName,
      username: parsed.data.username ?? null,
      bio: parsed.data.bio || null,
    })
    .eq("id", auth.user.id);

  if (error) {
    if (error.code === "23505") return { fieldErrors: { username: ["这个用户名已被占用"] } };
    return { message: "保存失败，请稍后再试。" };
  }
  revalidatePath("/account");
  return { ok: true, message: "已保存。" };
}

export async function setShowOnPostcard(_prev: FormState, formData: FormData): Promise<FormState> {
  const show = formData.get("show") === "1";

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { message: "登录已过期，请重新登录。" };

  const { error } = await supabase
    .from("profiles")
    .update({ show_on_postcard: show })
    .eq("id", auth.user.id);
  if (error) return { message: "保存失败，请稍后再试。" };

  revalidatePath("/account");
  return {
    ok: true,
    message: show ? "已开启：明信片上会显示你的昵称和头像。" : "已关闭：明信片上只显示“一位旅行者”。",
  };
}

export async function uploadAvatar(_prev: FormState, formData: FormData): Promise<FormState> {
  const file = formData.get("avatar");
  if (!(file instanceof File) || file.size === 0) return { message: "请选择一张图片。" };
  const ext = AVATAR_TYPES[file.type];
  if (!ext) return { message: "只支持 JPG、PNG、WebP。" };
  if (file.size > AVATAR_MAX_BYTES) return { message: "图片不能超过 2 MB。" };

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { message: "登录已过期，请重新登录。" };
  const uid = auth.user.id;

  const { data: profile } = await supabase.from("profiles").select("avatar_path").eq("id", uid).single();

  // Storage RLS only allows writes under "<uid>/".
  const path = `${uid}/${randomUUID()}.${ext}`;
  const { error: upErr } = await supabase.storage
    .from("avatars")
    .upload(path, file, { contentType: file.type, upsert: false });
  if (upErr) return { message: "上传失败，请稍后再试。" };

  const { error } = await supabase.from("profiles").update({ avatar_path: path }).eq("id", uid);
  if (error) {
    await supabase.storage.from("avatars").remove([path]);
    return { message: "保存失败，请稍后再试。" };
  }
  if (profile?.avatar_path) await supabase.storage.from("avatars").remove([profile.avatar_path]);

  revalidatePath("/account");
  return { ok: true, message: "头像已更新。" };
}

export async function deleteAccount(_prev: FormState, formData: FormData): Promise<FormState> {
  if (formData.get("confirm") !== "DELETE") {
    return { fieldErrors: { confirm: ["请输入 DELETE 确认"] } };
  }

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { message: "登录已过期，请重新登录。" };
  const uid = auth.user.id;

  // Remove the user's own storage objects first (no FK cascade into Storage).
  const { data: files } = await supabase.storage.from("avatars").list(uid, { limit: 1000 });
  if (files?.length) {
    await supabase.storage.from("avatars").remove(files.map((f) => `${uid}/${f.name}`));
  }
  const { data: ownedTrips } = await supabase.from("trips").select("id").eq("owner_id", uid);
  for (const t of ownedTrips ?? []) {
    const { data: mediaFiles } = await supabase.storage.from("trip-media").list(t.id, { limit: 1000 });
    if (mediaFiles?.length) {
      await supabase.storage.from("trip-media").remove(mediaFiles.map((f) => `${t.id}/${f.name}`));
    }
  }

  // Deleting the auth user cascades to profile, trips, memberships and cards.
  const admin = createAdminClient();
  const { error } = await admin.auth.admin.deleteUser(uid);
  if (error) return { message: "注销失败，请稍后再试或联系实例管理员。" };

  await supabase.auth.signOut();
  redirect("/?account=deleted");
}
