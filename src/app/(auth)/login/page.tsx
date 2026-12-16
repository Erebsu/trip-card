import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "../forms";

export const metadata: Metadata = { title: "登录" };

export default function LoginPage() {
  return (
    <>
      <h1 className="font-serif text-3xl font-semibold">登录</h1>
      <Suspense>
        <LoginForm />
      </Suspense>
    </>
  );
}
