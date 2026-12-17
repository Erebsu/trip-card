import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Notice } from "@/components/ui";
import { PageMotion } from "@/components/page-motion";
import { requireUser } from "@/lib/auth";
import { cardStatusLabel, visitorView, type CardStatus, type CardVisibility } from "@/lib/cards";
import { createClient } from "@/lib/supabase/server";
import { CreateCardForm } from "./forms";

export const metadata: Metadata = { title: "我的卡片" };

export default function CardsPage({ searchParams }: PageProps<"/cards">) {
  return (
    <PageMotion className="flex flex-col gap-7">
      <div className="flex flex-col gap-1.5">
        <p className="font-mono text-xs tracking-[0.2em] text-ink-soft">PHYSICAL NFC CARDS</p>
        <h1 className="font-serif text-3xl font-semibold">我的实体旅行卡</h1>
        <p className="max-w-2xl text-sm text-ink-soft sm:text-base">
          每张 NFC 卡片绑定一条加密随机链接，写入一次即可永久使用；随时在线切换要展示的旅行明信片。
        </p>
      </div>
      <Suspense fallback={<p className="text-ink-soft">加载中…</p>}>
        {searchParams.then((sp) => (
          <CardList released={sp.released === "1"} deleted={sp.deleted === "1"} />
        ))}
      </Suspense>
    </PageMotion>
  );
}

type CardRow = {
  id: string;
  card_name: string | null;
  status: CardStatus;
  visibility: CardVisibility;
  active_trip_id: string | null;
  trip: { id: string; owner_id: string; title: string; status: string; visibility: string } | null;
};

async function CardList({ released, deleted }: { released: boolean; deleted: boolean }) {
  const user = await requireUser("/cards");
  const supabase = await createClient();
  const [{ data: cards, error }, { data: memberships }] = await Promise.all([
    supabase
      .from("cards")
      .select("id, card_name, status, visibility, active_trip_id, trip:trips(id, owner_id, title, status, visibility)")
      .order("created_at")
      .overrideTypes<CardRow[], { merge: false }>(),
    supabase.from("trip_members").select("trip_id").eq("user_id", user.id).eq("role", "editor"),
  ]);
  const editable = new Set((memberships ?? []).map((m) => m.trip_id));

  return (
    <div className="flex flex-col gap-8">
      {released && <Notice tone="ok">已转让：这张卡不再属于你。拿到卡的人碰一下就能认领。</Notice>}
      {deleted && <Notice tone="ok">卡片已删除，它的链接已失效。</Notice>}
      {error && <Notice tone="danger">读取卡片失败，请刷新重试。</Notice>}

      {/* Physical-proportioned matte obsidian & copper NFC cards */}
      {cards?.length ? (
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {cards.map((c, idx) => {
            const view = visitorView({
              status: c.status,
              visibility: c.visibility,
              trip: c.trip,
              tripBindable: Boolean(c.trip && (c.trip.owner_id === user.id || editable.has(c.trip.id))),
            });
            const active = c.status === "active";
            return (
              <li key={c.id}>
                <Link
                  href={`/cards/${c.id}`}
                  className="group relative flex aspect-[1.58/1] flex-col justify-between overflow-hidden rounded-3xl border border-[#3a342e] p-5 text-[#f7f1e6] shadow-lg transition hover:-translate-y-1 hover:shadow-xl"
                  style={{
                    background: active
                      ? "linear-gradient(135deg, #1a2126 0%, #273036 58%, #3c2b26 100%)"
                      : "linear-gradient(135deg, #272729 0%, #3a3739 100%)",
                  }}
                >
                  {/* Subtle PCB-inspired corner gold trace lines */}
                  <svg
                    viewBox="0 0 220 140"
                    aria-hidden
                    className="pointer-events-none absolute right-0 top-0 h-full w-auto opacity-15"
                  >
                    <path
                      d="M150 0 V32 L175 56 H220 M176 0 V24 L196 44 H220 M130 140 V106 L158 78 H220"
                      fill="none"
                      stroke="#e6b87d"
                      strokeWidth="1.5"
                    />
                    <circle cx="150" cy="32" r="2.5" fill="#e6b87d" />
                    <circle cx="158" cy="78" r="2.5" fill="#e6b87d" />
                  </svg>

                  {/* Top row: LED indicator + card serial + NFC wave icon */}
                  <div className="relative z-10 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        aria-hidden
                        className={`inline-block size-2.5 rounded-full ${
                          active ? "tc-led bg-[#ff5a45]" : "bg-white/30"
                        }`}
                      />
                      <span className="font-mono text-[11px] tracking-[0.22em] text-[#e6b87d]">
                        TRIP CARD {String(idx + 1).padStart(2, "0")}
                      </span>
                    </div>
                    <svg
                      width="20"
                      height="20"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="#e6b87d"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      aria-hidden
                      className="opacity-80"
                    >
                      <path d="M8.5 15.5a5 5 0 0 1 0-7" />
                      <path d="M11.8 18a8.5 8.5 0 0 1 0-12" />
                      <path d="M15.2 20.5a12 12 0 0 1 0-17" />
                    </svg>
                  </div>

                  {/* Middle: card name & bound trip */}
                  <div className="relative z-10 flex flex-col gap-1">
                    <span className="truncate font-serif text-xl font-semibold text-white group-hover:text-[#ffd5a6]">
                      {c.card_name ?? "未命名旅行卡"}
                    </span>
                    <span className="truncate text-xs text-white/70">
                      {c.trip ? `正在展示 · ${c.trip.title}` : "尚未绑定旅行（点此绑定）"}
                    </span>
                  </div>

                  {/* Bottom row: status pills + manage cue */}
                  <div className="relative z-10 flex items-center justify-between gap-2 border-t border-white/12 pt-2.5 text-[11px]">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-full px-2 py-0.5 font-medium ${
                          active
                            ? view === "ok"
                              ? "bg-[#2c6e50]/80 text-[#d8f8e8]"
                              : "bg-[#b83a2b]/80 text-white"
                            : "bg-white/15 text-white/80"
                        }`}
                      >
                        {active ? (view === "ok" ? "碰卡可浏览" : "访客暂不可见") : cardStatusLabel[c.status]}
                      </span>
                      {c.visibility === "private" && (
                        <span className="rounded-full bg-white/12 px-2 py-0.5 text-white/80">只有我</span>
                      )}
                    </div>
                    <span className="font-mono text-[#e6b87d] transition group-hover:translate-x-0.5">
                      管理 / 写卡 →
                    </span>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        !error && (
          <div className="rounded-3xl border border-dashed border-line bg-paper-raised/60 px-6 py-12 text-center text-sm text-ink-soft">
            还没有实体卡片。在下方发行第一张卡，生成链接并写入 NFC 芯片。
          </div>
        )
      )}

      {/* Issue new card + Web NFC & TagWriter clear overview */}
      <section className="tc-card flex flex-col gap-4 rounded-3xl p-5 sm:p-6">
        <div className="flex flex-col gap-1">
          <h2 className="font-serif text-xl font-semibold">发行新卡片</h2>
          <p className="text-xs leading-relaxed text-ink-soft sm:text-sm">
            创建后会带你一步步把链接写进卡里。已有的卡要重写，点进卡片按“生成新链接并写卡”。
          </p>
        </div>

        <CreateCardForm />

        <details className="group rounded-2xl border border-dashed border-line px-4 py-3 text-xs text-ink-soft">
          <summary className="cursor-pointer list-none font-semibold text-ink select-none [&::-webkit-details-marker]:hidden">
            写卡帮助
            <span className="ml-1 font-normal text-ink-soft group-open:hidden">▸</span>
            <span className="ml-1 hidden font-normal text-ink-soft group-open:inline">▾</span>
          </summary>
          <ul className="mt-2.5 flex list-disc flex-col gap-1.5 pl-4 leading-relaxed">
            <li>
              <strong className="text-ink">安卓 + Google Chrome</strong>：写卡向导里直接点按钮，贴卡就写好了。
            </li>
            <li>
              <strong className="text-ink">iPhone、Via、系统浏览器</strong>：复制链接，用 NXP TagWriter（或 NFC Tools）写入。
            </li>
            <li>
              <strong className="text-ink">全新焊接的芯片</strong>报“编码错误 / 存储失败”：先在 TagWriter 里“清除标签 → 擦写并格式化为NDEF”，大小填 872。
            </li>
            <li>
              <strong className="text-ink">送给别人</strong>：先写好卡，再在卡片页“更多操作 → 转让”。对方碰一下、登录后就能认领，不用自己写卡。
            </li>
            <li>永远不要锁定卡片，锁定不可逆。</li>
          </ul>
        </details>
      </section>
    </div>
  );
}
