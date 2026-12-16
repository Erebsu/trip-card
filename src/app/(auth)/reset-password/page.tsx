import type { Metadata } from "next";
import { ResetPasswordForm } from "../forms";

export const metadata: Metadata = { title: "设置新密码" };

/** Reached from the recovery email via /auth/confirm, which signs the user in. */
export default function ResetPasswordPage() {
  return (
    <>
      <h1 className="font-serif text-3xl font-semibold">设置新密码</h1>
      <ResetPasswordForm />
    </>
  );
}
