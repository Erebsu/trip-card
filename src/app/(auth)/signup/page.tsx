import type { Metadata } from "next";
import { SignupForm } from "../forms";

export const metadata: Metadata = { title: "注册" };

export default function SignupPage() {
  return (
    <>
      <h1 className="font-serif text-3xl font-semibold">创建账号</h1>
      <SignupForm />
    </>
  );
}
