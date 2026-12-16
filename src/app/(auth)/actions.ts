"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { publicEnv } from "@/lib/env";
import { safeNextPath } from "@/lib/safe-redirect";
import type { FormState } from "@/lib/form-state";
import { isPlaceholderEmail, parseLoginIdentifier, placeholderEmail, usernameSchema } from "@/lib/login-identity";

const email = z.string().trim().toLowerCase().email("请输入有效的邮箱地址").max(254);
// bcrypt (used by Supabase Auth) only looks at the first 72 bytes.
const password = z
  .string()
  .min(8, "密码至少 8 位")
  .refine((p) => new TextEncoder().encode(p).length <= 72, "密码过长（最多 72 字节）");

const BAD_LOGIN: FormState = { message: "用户名 / 邮箱或密码不正确。" };

/** Profile id for a username (usernames are public, so this leaks nothing). */
async function profileIdForUsername(username: string): Promise<string | null> {
  const { data } = await createAdminClient()
    .from("profiles")
    .select("id")
    .eq("username", username)
    .maybeSingle<{ id: string }>();
  return data?.id ?? null;
}

/** The auth email behind a username, or null if there is no such user. */
async function loginEmailForUsername(username: string): Promise<string | null> {
  const id = await profileIdForUsername(username);
  if (!id) return null;
  const { data } = await createAdminClient().auth.admin.getUserById(id);
  return data.user?.email ?? null;
}

export async function signIn(_prev: FormState, formData: FormData): Promise<FormState> {
  const who = parseLoginIdentifier(formData.get("identifier"));
  const pw = formData.get("password");
  if (!who) return { fieldErrors: { identifier: ["请输入用户名或邮箱"] } };
  if (typeof pw !== "string" || !pw) return { fieldErrors: { password: ["请输入密码"] } };

  const loginEmail = who.kind === "email" ? who.email : await loginEmailForUsername(who.username);
  if (!loginEmail) return BAD_LOGIN;

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email: loginEmail, password: pw });
  if (error) {
    if (error.code === "email_not_confirmed") {
      return { message: "邮箱尚未验证，请先点击验证邮件里的链接。" };
    }
    return BAD_LOGIN;
  }
  redirect(safeNextPath(formData.get("next")));
}

const TAKEN: FormState = { fieldErrors: { username: ["这个用户名已经有人用了，换一个吧"] } };

export async function signUp(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = z
    .object({
      username: usernameSchema,
      email: email.optional(),
      password,
      displayName: z.string().trim().max(60, "昵称最多 60 字").optional(),
    })
    .safeParse({
      username: formData.get("username") ?? "",
      email: formData.get("email") || undefined,
      password: formData.get("password"),
      displayName: formData.get("displayName") || undefined,
    });
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors };
  const { username, displayName } = parsed.data;

  if (await profileIdForUsername(username)) return TAKEN;

  const { siteUrl } = publicEnv();
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email ?? placeholderEmail(),
    password: parsed.data.password,
    options: {
      emailRedirectTo: `${siteUrl}/auth/confirm?next=/dashboard`,
      data: { display_name: displayName ?? username },
    },
  });
  if (error) {
    if (error.code === "weak_password") return { message: "密码强度不够，请换一个更复杂的密码。" };
    if (error.code === "over_email_send_rate_limit") return { message: "发送太频繁，请稍后再试。" };
    if (error.code === "user_already_exists" || error.code === "email_exists") {
      if (!parsed.data.email) return TAKEN;
      return { fieldErrors: { email: ["这个邮箱已经注册过了，请直接登录"] } };
    }
    if (error.code === "email_address_invalid") return { fieldErrors: { email: ["这个邮箱地址无法使用，请换一个"] } };
    return { message: "注册失败，请稍后再试。" };
  }

  const admin = createAdminClient();
  const newUserId = data.user?.id;
  // A placeholder address can never be verified: if this instance requires
  // email confirmation, a username-only account would be stuck forever.
  if (!data.session && newUserId && !parsed.data.email) {
    await admin.auth.admin.deleteUser(newUserId);
    return { fieldErrors: { email: ["本站开启了邮箱验证，注册时请填写邮箱"] } };
  }
  if (newUserId) {
    // Claim the username. Loses only if someone took it in the last moment.
    const { error: nameErr } = await admin.from("profiles").update({ username }).eq("id", newUserId);
    if (nameErr) {
      if (data.session) {
        await supabase.auth.signOut();
        await admin.auth.admin.deleteUser(newUserId);
      }
      return nameErr.code === "23505" ? TAKEN : { message: "注册失败，请稍后再试。" };
    }
  }

  // Email confirmation disabled on this instance -> already signed in.
  if (data.session) redirect("/dashboard");
  return { ok: true, message: "验证邮件已发送，请打开邮箱点击链接完成注册。" };
}

export async function requestPasswordReset(_prev: FormState, formData: FormData): Promise<FormState> {
  const who = parseLoginIdentifier(formData.get("identifier"));
  if (!who) return { fieldErrors: { identifier: ["请输入用户名或邮箱"] } };

  const target = who.kind === "email" ? who.email : await loginEmailForUsername(who.username);
  if (target && isPlaceholderEmail(target)) {
    return { message: "这个账号注册时没有填邮箱，没法通过邮件找回密码。请联系网站管理员帮你重设。" };
  }
  if (target) {
    const { siteUrl } = publicEnv();
    const supabase = await createClient();
    await supabase.auth.resetPasswordForEmail(target, {
      redirectTo: `${siteUrl}/auth/confirm?next=/reset-password`,
    });
  }
  return { ok: true, message: "如果这个账号存在并绑定了邮箱，你会收到一封重置密码的邮件。" };
}

export async function updatePassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = z
    .object({ password, confirm: z.string() })
    .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "两次输入不一致" })
    .safeParse({ password: formData.get("password"), confirm: formData.get("confirm") });
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors };

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { message: "重置链接已失效，请重新申请。" };

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    if (error.code === "same_password") return { message: "新密码不能和旧密码相同。" };
    return { message: "修改失败，请稍后再试。" };
  }
  redirect("/dashboard");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
