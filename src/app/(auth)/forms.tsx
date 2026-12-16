"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { Field, FormMessage, SubmitButton } from "@/components/form";
import { initialFormState } from "@/lib/form-state";
import { requestPasswordReset, signIn, signUp, updatePassword } from "./actions";

export function LoginForm() {
  const params = useSearchParams();
  const [state, action] = useActionState(signIn, initialFormState);
  const linkError = params.get("error") === "link";
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="next" value={params.get("next") ?? ""} />
      {linkError && !state.message && (
        <FormMessage state={{ message: "链接无效或已过期，请重新操作。" }} />
      )}
      <FormMessage state={state} />
      <Field label="邮箱" name="email" type="email" autoComplete="email" required errors={state.fieldErrors?.email} />
      <Field
        label="密码"
        name="password"
        type="password"
        autoComplete="current-password"
        required
        errors={state.fieldErrors?.password}
      />
      <SubmitButton>登录</SubmitButton>
      <div className="flex justify-between text-sm text-ink-soft">
        <Link href="/forgot-password" className="hover:text-accent">
          忘记密码
        </Link>
        <Link href="/signup" className="hover:text-accent">
          注册新账号
        </Link>
      </div>
    </form>
  );
}

export function SignupForm() {
  const [state, action] = useActionState(signUp, initialFormState);
  if (state.ok) return <FormMessage state={state} />;
  return (
    <form action={action} className="flex flex-col gap-4">
      <FormMessage state={state} />
      <Field
        label="昵称（可选，公开显示）"
        name="displayName"
        maxLength={60}
        autoComplete="nickname"
        errors={state.fieldErrors?.displayName}
      />
      <Field label="邮箱" name="email" type="email" autoComplete="email" required errors={state.fieldErrors?.email} />
      <Field
        label="密码"
        name="password"
        type="password"
        autoComplete="new-password"
        minLength={8}
        required
        hint="至少 8 位"
        errors={state.fieldErrors?.password}
      />
      <SubmitButton>注册</SubmitButton>
      <p className="text-sm text-ink-soft">
        已有账号？
        <Link href="/login" className="text-accent">
          登录
        </Link>
      </p>
    </form>
  );
}

export function ForgotPasswordForm() {
  const [state, action] = useActionState(requestPasswordReset, initialFormState);
  if (state.ok) return <FormMessage state={state} />;
  return (
    <form action={action} className="flex flex-col gap-4">
      <FormMessage state={state} />
      <Field label="注册邮箱" name="email" type="email" autoComplete="email" required errors={state.fieldErrors?.email} />
      <SubmitButton>发送重置邮件</SubmitButton>
    </form>
  );
}

export function ResetPasswordForm() {
  const [state, action] = useActionState(updatePassword, initialFormState);
  return (
    <form action={action} className="flex flex-col gap-4">
      <FormMessage state={state} />
      <Field
        label="新密码"
        name="password"
        type="password"
        autoComplete="new-password"
        minLength={8}
        required
        errors={state.fieldErrors?.password}
      />
      <Field
        label="再输入一次"
        name="confirm"
        type="password"
        autoComplete="new-password"
        required
        errors={state.fieldErrors?.confirm}
      />
      <SubmitButton>保存新密码</SubmitButton>
    </form>
  );
}
