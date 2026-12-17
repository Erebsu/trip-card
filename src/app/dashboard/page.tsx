import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageMotion } from "@/components/page-motion";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "首页" };

export default function DashboardPage() {
  return (
    <Suspense fallback={<p className="text-ink-soft">加载中…</p>}>
      <PageMotion>
        <Dashboard />
      </PageMotion>
    </Suspense>
  );
}

async function Dashboard() {
  const user = await requireUser("/dashboard");
  const supabase = await createClient();
  const [{ data: profile }, { count: tripCount }, { count: cardCount }, { count: boundCount }] = await Promise.all([
    supabase.from("profiles").select("display_name").eq("id", user.id).single(),
    supabase.from("trips").select("id", { count: "exact", head: true }).eq("status", "active"),
    supabase.from("cards").select("id", { count: "exact", head: true }),
    supabase.from("cards").select("id", { count: "exact", head: true }).not("active_trip_id", "is", null),
  ]);

  return (
    <div className="flex flex-col gap-8">
      <header className="tc-card tc-rise overflow-hidden rounded-2xl">
        <div className="tc-airmail-bar h-1.5 w-full" aria-hidden />
        <div className="flex flex-wrap items-center justify-between gap-4 p-6">
          <div className="flex flex-col gap-1">
            <p className="font-mono text-xs tracking-[0.2em] text-ink-soft">TRAVELER DESK</p>
            <h1 className="font-serif text-3xl font-semibold">你好，{profile?.display_name ?? "旅行者"}</h1>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Link
              href="/trips/new"
              className="rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-accent-ink shadow-xs hover:opacity-90"
            >
              + 新建旅行
            </Link>
            <Link
              href="/cards"
              className="rounded-xl border border-line bg-paper px-4 py-2.5 text-sm font-semibold hover:border-ink-soft"
            >
              管理卡片
            </Link>
          </div>
        </div>
      </header>

      <div className="grid gap-4 sm:grid-cols-3">
        <Link href="/trips" className="tc-card group flex flex-col gap-1 rounded-2xl p-5 transition hover:border-accent">
          <p className="text-xs font-medium text-ink-soft">进行中的旅行</p>
          <p className="font-serif text-4xl font-semibold text-ink group-hover:text-accent">{tripCount ?? 0}</p>
          <span className="mt-1 text-xs text-ink-soft">进入旅行工作台 →</span>
        </Link>
        <Link href="/cards" className="tc-card group flex flex-col gap-1 rounded-2xl p-5 transition hover:border-accent">
          <p className="text-xs font-medium text-ink-soft">NFC 卡片总数</p>
          <p className="font-serif text-4xl font-semibold text-ink group-hover:text-accent">{cardCount ?? 0}</p>
          <span className="mt-1 text-xs text-ink-soft">查看卡片与换码 →</span>
        </Link>
        <Link href="/cards" className="tc-card group flex flex-col gap-1 rounded-2xl p-5 transition hover:border-accent">
          <p className="text-xs font-medium text-ink-soft">已绑定展示中</p>
          <p className="font-serif text-4xl font-semibold text-ok">{boundCount ?? 0}</p>
          <span className="mt-1 text-xs text-ink-soft">随时可切换展示旅行 →</span>
        </Link>
      </div>
    </div>
  );
}
