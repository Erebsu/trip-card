import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ActionForm } from "@/components/action-form";
import { PageMotion } from "@/components/page-motion";
import { MiniPostcardBanner } from "@/components/postcard-art";
import { Badge, Notice } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import {
  formatDateRange,
  roleLabel,
  uuidSchema,
  visibilityLabel,
  type TripRole,
  type TripStatus,
  type TripVisibility,
} from "@/lib/trips";
import { emptyTrash, restoreTrip } from "./actions";

export const metadata: Metadata = { title: "我的旅行" };

const VIEWS = {
  active: { label: "进行中", status: "active" },
  archived: { label: "已归档", status: "archived" },
  trash: { label: "回收站", status: "trashed" },
} as const satisfies Record<string, { label: string; status: TripStatus }>;
type View = keyof typeof VIEWS;

export default function TripsPage({ searchParams }: PageProps<"/trips">) {
  return (
    <PageMotion className="flex flex-col gap-7">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <p className="font-mono text-xs tracking-[0.2em] text-ink-soft">POSTCARD COLLECTION</p>
          <h1 className="font-serif text-3xl font-semibold">我的旅行</h1>
        </div>
        <Link
          href="/trips/new"
          className="rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-accent-ink shadow-xs hover:opacity-90"
        >
          + 新建旅行
        </Link>
      </div>
      <Suspense fallback={<p className="text-ink-soft">加载中…</p>}>
        {searchParams.then((sp) => (
          <TripList
            view={sp.view === "archived" || sp.view === "trash" ? sp.view : "active"}
            emptied={typeof sp.emptied === "string" ? Number.parseInt(sp.emptied, 10) || 0 : null}
            trashedId={typeof sp.trashed === "string" && uuidSchema.safeParse(sp.trashed).success ? sp.trashed : null}
          />
        ))}
      </Suspense>
    </PageMotion>
  );
}

type TripRow = {
  id: string;
  owner_id: string;
  title: string;
  destination: string | null;
  start_date: string | null;
  end_date: string | null;
  visibility: TripVisibility;
  status: TripStatus;
  trashed_at: string | null;
  postcard_style: string | null;
};

async function TripList({
  view,
  trashedId,
  emptied,
}: {
  view: View;
  trashedId: string | null;
  emptied: number | null;
}) {
  const user = await requireUser(`/trips?view=${view}`);
  const supabase = await createClient();

  let query = supabase
    .from("trips")
    .select("id, owner_id, title, destination, start_date, end_date, visibility, status, trashed_at, postcard_style")
    .eq("status", VIEWS[view].status);
  query =
    view === "trash"
      ? query.eq("owner_id", user.id).order("trashed_at", { ascending: false })
      : query.order("start_date", { ascending: false, nullsFirst: true }).order("created_at", { ascending: false });

  const [{ data: trips, error }, { data: memberships }, { data: cards }, { data: justTrashed }] = await Promise.all([
    query.overrideTypes<TripRow[], { merge: false }>(),
    supabase.from("trip_members").select("trip_id, role").eq("user_id", user.id),
    supabase.from("cards").select("active_trip_id").not("active_trip_id", "is", null),
    trashedId
      ? supabase.from("trips").select("id, title").eq("id", trashedId).eq("status", "trashed").maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const roles = new Map<string, TripRole>((memberships ?? []).map((m) => [m.trip_id, m.role]));
  const cardCount = new Map<string, number>();
  for (const c of cards ?? []) cardCount.set(c.active_trip_id, (cardCount.get(c.active_trip_id) ?? 0) + 1);

  return (
    <div className="flex flex-col gap-6">
      <nav aria-label="旅行分类" className="inline-flex w-fit rounded-full border border-line bg-paper-raised p-1">
        {(Object.keys(VIEWS) as View[]).map((v) => (
          <Link
            key={v}
            href={v === "active" ? "/trips" : `/trips?view=${v}`}
            aria-current={v === view ? "page" : undefined}
            className="rounded-full px-4 py-1.5 text-sm text-ink-soft transition hover:text-ink aria-[current=page]:bg-ink aria-[current=page]:font-semibold aria-[current=page]:text-paper-raised"
          >
            {VIEWS[v].label}
          </Link>
        ))}
      </nav>

      {justTrashed && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-ok/40 bg-ok/5 px-4 py-3 text-sm">
          <span className="text-ok">「{justTrashed.title}」已移入回收站。绑定它的卡片暂时不显示内容。</span>
          <ActionForm action={restoreTrip} hidden={{ id: justTrashed.id }} label="撤销" />
        </div>
      )}

      {view === "trash" && emptied !== null && emptied > 0 && (
        <Notice tone="ok">已永久删除 {emptied} 个旅行。</Notice>
      )}

      {view === "trash" && (
        <Notice>
          回收站里的旅行只有你能看到，绑定它们的卡片暂时不显示内容。恢复后一切照旧；永久删除后无法找回，绑定的卡片会变成“未绑定”。
        </Notice>
      )}

      {error && <Notice tone="danger">读取旅行失败，请刷新重试。</Notice>}

      {trips?.length === 0 && (
        <div className="rounded-2xl border border-dashed border-line bg-paper-raised/60 px-6 py-14 text-center text-ink-soft">
          {view === "active" && (
            <>
              <p className="font-serif text-lg text-ink">还没有旅行明信片</p>
              <p className="mt-1 text-sm">创建第一段旅程，在地图上点亮你的地标与路线。</p>
              <Link
                href="/trips/new"
                className="mt-4 inline-block rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-accent-ink hover:opacity-90"
              >
                创建第一个旅行 →
              </Link>
            </>
          )}
          {view === "archived" && <p>没有归档的旅行。旅行结束后可以归档，让列表更清爽。</p>}
          {view === "trash" && <p>回收站是空的。</p>}
        </div>
      )}

      <ul className="grid gap-4 sm:grid-cols-2">
        {trips?.map((t) => {
          const role: TripRole = t.owner_id === user.id ? "owner" : (roles.get(t.id) ?? "viewer");
          const dates = formatDateRange(t.start_date, t.end_date);
          const n = cardCount.get(t.id) ?? 0;
          return (
            <li key={t.id}>
              <Link
                href={`/trips/${t.id}`}
                className="tc-card group flex h-full flex-col overflow-hidden rounded-3xl transition hover:-translate-y-1 hover:border-accent"
              >
                <MiniPostcardBanner destination={t.destination} title={t.title} style={t.postcard_style} />
                <div className="flex flex-1 flex-col justify-between gap-4 p-5">
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-serif text-xl font-semibold break-words group-hover:text-accent">
                        {t.title}
                      </span>
                      <span className="shrink-0 font-mono text-[11px] text-ink-soft opacity-70 group-hover:text-accent group-hover:opacity-100">
                        进入 →
                      </span>
                    </div>
                    <span className="text-xs text-ink-soft">{dates || "未设置旅行日期"}</span>
                  </div>

                  <div className="flex flex-wrap gap-1.5 border-t border-dashed border-line pt-3">
                    {role !== "owner" && <Badge tone="accent">{roleLabel[role]}</Badge>}
                    <Badge>{visibilityLabel[t.visibility]}</Badge>
                    {n > 0 && <Badge tone="ok">{n} 张 NFC 卡展示中</Badge>}
                    {t.trashed_at && <Badge tone="danger">{daysAgo(t.trashed_at)}移入</Badge>}
                  </div>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>

      {view === "trash" && Boolean(trips?.length) && (
        <div className="self-end">
          <ActionForm
            action={emptyTrash}
            hidden={{}}
            label="清空回收站"
            variant="danger"
            confirm={`将永久删除回收站里的 ${trips!.length} 个旅行，无法找回。`}
            confirmLabel="永久删除全部"
          />
        </div>
      )}
    </div>
  );
}

function daysAgo(iso: string) {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  return days <= 0 ? "今天" : `${days} 天前`;
}
