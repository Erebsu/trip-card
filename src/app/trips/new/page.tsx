import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageMotion } from "@/components/page-motion";
import { requireUser } from "@/lib/auth";
import { TripForm } from "../forms";

export const metadata: Metadata = { title: "新建旅行" };

export default function NewTripPage() {
  return (
    <PageMotion className="flex max-w-xl flex-col gap-8">
      <div className="flex flex-col gap-2">
        <Link href="/trips" className="text-sm text-ink-soft hover:text-accent">
          ← 我的旅行
        </Link>
        <h1 className="font-serif text-3xl font-semibold">新建旅行</h1>
        <p className="text-ink-soft">先填基本信息，创建后就能添加地点、行程和照片。</p>
      </div>
      <Suspense fallback={<p className="text-ink-soft">加载中…</p>}>
        <SignedInForm />
      </Suspense>
    </PageMotion>
  );
}

async function SignedInForm() {
  await requireUser("/trips/new");
  return <TripForm />;
}
