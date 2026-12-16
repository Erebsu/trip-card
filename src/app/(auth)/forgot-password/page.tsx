import type { Metadata } from "next";
import { ForgotPasswordForm } from "../forms";

export const metadata: Metadata = { title: "找回密码" };

export default function ForgotPasswordPage() {
  return (
    <>
      <h1 className="font-serif text-3xl font-semibold">找回密码</h1>
      <p className="text-sm text-ink-soft">输入注册邮箱，我们会发送一个重置链接。</p>
      <ForgotPasswordForm />
    </>
  );
}
