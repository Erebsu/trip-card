"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { publicEnv } from "@/lib/env";
import { safeNextPath } from "@/lib/safe-redirect";
import type { FormState } from "@/lib/form-state";

const email = z.string().trim().toLowerCase().email("请输入有效的邮箱地址").max(254);
// bcrypt (used by Supabase Auth) only looks at the first 72 bytes.
const password = z
  .string()
  .min(8, "密码至少 8 位")
  .refine((p) => new TextEncoder().encode(p).length <= 72, "密码过长（最多 72 字节）");

export async function signIn(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = z
    .object({ email, password: z.string().min(1, "请输入密码") })
    .safeParse({ email: formData.get("email"), password: formData.get("password") });
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    if (error.code === "email_not_confirmed") {
      return { message: "邮箱尚未验证，请先点击验证邮件里的链接。" };
    }
    return { message: "邮箱或密码不正确。" };
  }
  redirect(safeNextPath(formData.get("next")));
}

export async function signUp(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = z
    .object({
      email,
      password,
      displayName: z.string().trim().max(60, "昵称最多 60 字").optional(),
    })
    .safeParse({
      email: formData.get("email"),
      password: formData.get("password"),
      displayName: formData.get("displayName") || undefined,
    });
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors };

  const { siteUrl } = publicEnv();
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      emailRedirectTo: `${siteUrl}/auth/confirm?next=/dashboard`,
      data: parsed.data.displayName ? { display_name: parsed.data.displayName } : {},
    },
  });
  if (error) {
    if (error.code === "weak_password") return { message: "密码强度不够，请换一个更复杂的密码。" };
    if (error.code === "over_email_send_rate_limit") return { message: "发送太频繁，请稍后再试。" };
    return { message: "注册失败，请稍后再试。" };
  }
  // Email confirmation disabled on this instance -> already signed in.
  if (data.session) redirect("/dashboard");
  // Same response whether or not the address already exists (no account enumeration).
  return { ok: true, message: "验证邮件已发送，请打开邮箱点击链接完成注册。" };
}

export async function requestPasswordReset(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = email.safeParse(formData.get("email"));
  if (!parsed.success) return { fieldErrors: { email: ["请输入有效的邮箱地址"] } };

  const { siteUrl } = publicEnv();
  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(parsed.data, {
    redirectTo: `${siteUrl}/auth/confirm?next=/reset-password`,
  });
  return { ok: true, message: "如果该邮箱已注册，你会收到一封重置密码的邮件。" };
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
