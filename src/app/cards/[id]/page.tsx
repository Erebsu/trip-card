import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ActionForm } from "@/components/action-form";
import { PageMotion } from "@/components/page-motion";
import { Badge, Notice, Section } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import {
  cardStatusLabel,
  visitorView,
  visitorViewText,
  type CardStatus,
  type CardVisibility,
} from "@/lib/cards";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/trips";
import { deleteCard, releaseCard, rotateCard, setCardStatus } from "../actions";
import { CardSettingsForm, type BindableTrip } from "../forms";

export const metadata: Metadata = { title: "管理卡片" };

export default function CardPage({ params, searchParams }: PageProps<"/cards/[id]">) {
  return (
    <PageMotion className="flex flex-col gap-8">
      <Link href="/cards" className="text-sm text-ink-soft hover:text-accent">
        ← 我的卡片
      </Link>
      <Suspense fallback={<p className="text-ink-soft">加载中…</p>}>
        {Promise.all([params, searchParams]).then(([p, sp]) => (
          <CardDetail id={p.id} claimed={sp.claimed === "1"} />
        ))}
      </Suspense>
    </PageMotion>
  );
}

type Card = {
  id: string;
  card_name: string | null;
  status: CardStatus;
  visibility: CardVisibility;
  active_trip_id: string | null;
  created_at: string;
  trip: { id: string; title: string; status: string; visibility: string } | null;
};

async function CardDetail({ id, claimed }: { id: string; claimed: boolean }) {
  if (!uuidSchema.safeParse(id).success) notFound();
  const user = await requireUser(`/cards/${id}`);
  const supabase = await createClient();

  const [{ data: card }, { data: trips }, { data: memberships }] = await Promise.all([
    supabase
      .from("cards")
      .select("id, card_name, status, visibility, active_trip_id, created_at, trip:trips(id, title, status, visibility)")
      .eq("id", id)
      .maybeSingle<Card>(),
    supabase
      .from("trips")
      .select("id, owner_id, title, visibility, status")
      .neq("status", "trashed")
      .order("status")
      .order("start_date", { ascending: false, nullsFirst: true }),
    supabase.from("trip_members").select("trip_id").eq("user_id", user.id).eq("role", "editor"),
  ]);
  if (!card) notFound();

  // A card may only show a trip its owner can edit (enforced by RLS on update
  // and re-checked by get_card_page).
  const editable = new Set((memberships ?? []).map((m) => m.trip_id));
  const bindable: BindableTrip[] = (trips ?? [])
    .filter((t) => t.owner_id === user.id || editable.has(t.id))
    .map(({ id, title, visibility, status }) => ({ id, title, visibility, status }));
  const tripBindable = Boolean(card.trip && bindable.some((t) => t.id === card.trip!.id));
  const view = visitorView({ status: card.status, visibility: card.visibility, trip: card.trip, tripBindable });
  const idField = { id: card.id };

  return (
    <div className="flex flex-col gap-8">
      <header className="tc-card overflow-hidden rounded-2xl">
        <div className="tc-airmail-bar h-1 w-full" aria-hidden />
        <div className="flex flex-wrap items-center justify-between gap-4 p-5">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <span
                aria-hidden
                className={`inline-block size-2.5 rounded-full ${
                  card.status === "active" ? "tc-led bg-accent" : "bg-ink-soft/40"
                }`}
              />
              <h1 className="font-serif text-2xl font-semibold break-words sm:text-3xl">
                {card.card_name ?? "未命名卡片"}
              </h1>
              <Badge tone={card.status === "active" ? "ok" : "danger"}>{cardStatusLabel[card.status]}</Badge>
            </div>
            <p className="text-xs text-ink-soft">创建于 {new Date(card.created_at).toLocaleDateString("zh-CN")}</p>
          </div>
          {card.trip && (
            <Link
              href={`/trips/${card.trip.id}`}
              className="rounded-xl border border-line bg-paper px-3.5 py-2 text-xs font-semibold hover:border-accent hover:text-accent"
            >
              编辑绑定旅行：{card.trip.title} →
            </Link>
          )}
        </div>
      </header>

      {claimed && <Notice tone="ok">认领成功！这张卡现在属于你。选择要展示的旅行吧。</Notice>}
      <Notice tone={view === "ok" ? "ok" : "neutral"}>
        {visitorViewText[view]}
        {view === "trip_private" && card.trip && (
          <>
            {" "}
            <Link href={`/trips/${card.trip.id}`} className="font-semibold underline">
              修改旅行可见范围 →
            </Link>
          </>
        )}
      </Notice>

      {/* Quick jumps: the page is long on phones. */}
      <nav aria-label="页面导航" className="-mt-3 flex gap-2 overflow-x-auto pb-1 text-sm">
        {(
          [
            ["#write", "写卡 / 换码"],
            ["#display", "展示设置"],
            ["#more", "挂失 · 转让 · 删除"],
          ] as const
        ).map(([href, label]) => (
          <a
            key={href}
            href={href}
            className="shrink-0 rounded-full border border-line bg-paper-raised px-3.5 py-2 font-medium hover:border-accent hover:text-accent"
          >
            {label}
          </a>
        ))}
      </nav>

      <Section
        id="write"
        title="写卡 / 换码"
        description="网站只保存链接的指纹，旧链接没法再显示。要写卡，就生成一条新链接。"
      >
        <p className="text-sm text-ink-soft">
          什么时候用：第一次写卡、换了网址（域名）、忘了链接，或者怀疑链接被别人抄走。点下面的按钮会生成新链接并带你一步步写进卡里，
          <strong className="text-ink">旧链接立即失效</strong>。
        </p>
        <ActionForm
          action={rotateCard}
          hidden={idField}
          label="生成新链接并写卡"
          variant="primary"
          confirm="旧链接马上失效，卡片在重写之前碰了会打不开。确定继续？"
          confirmLabel="确定，生成新链接"
        />
      </Section>

      <Section id="display" title="展示设置">
        {bindable.length === 0 && (
          <p className="text-sm text-ink-soft">
            你还没有可以展示的旅行。{" "}
            <Link href="/trips/new" className="font-semibold text-accent hover:underline">
              先创建一个 →
            </Link>
          </p>
        )}
        {card.trip && !tripBindable && (
          <Notice>
            之前绑定的旅行“{card.trip.title}”已不可用（在回收站中，或你已不再是它的编辑者），访客看不到它。
          </Notice>
        )}
        <CardSettingsForm
          card={{
            id: card.id,
            name: card.card_name ?? "",
            tripId: card.active_trip_id ?? "",
            visibility: card.visibility,
          }}
          trips={bindable}
        />
      </Section>

      <details id="more" className="group scroll-mt-32 border-t border-line pt-6">
        <summary className="cursor-pointer list-none font-serif text-lg font-semibold select-none [&::-webkit-details-marker]:hidden">
          更多操作：挂失 · 转让 · 删除
          <span className="ml-2 text-sm text-ink-soft group-open:hidden">展开 ▸</span>
          <span className="ml-2 hidden text-sm text-ink-soft group-open:inline">收起 ▾</span>
        </summary>
        <div className="mt-6 flex flex-col gap-8">
      <Section
        title="挂失"
        description={card.status === "active" ? "卡丢了？先挂失，别人碰卡只会看到“已挂失”。" : "找回卡片后可以恢复。"}
      >
        <div>
          {card.status === "active" ? (
            <ActionForm
              action={setCardStatus}
              hidden={{ ...idField, status: "lost" }}
              label="挂失"
              confirm="挂失后别人碰卡看不到旅行内容。随时可以解除。如果要彻底作废旧链接，挂失后再“换码”。"
              confirmLabel="确认挂失"
            />
          ) : (
            <ActionForm action={setCardStatus} hidden={{ ...idField, status: "active" }} label="解除挂失，恢复正常" variant="primary" />
          )}
        </div>
      </Section>

      <Section title="转让" description="把卡送给别人：解除你和这张卡的绑定，拿到卡的人登录后碰一下就能认领。">
        <ActionForm
          action={releaseCard}
          hidden={idField}
          label="解除绑定并转让"
          variant="danger"
          confirm={
            <>
              <p>卡片名称和绑定的旅行会被清空，不会带给新主人；你的旅行本身不受影响。</p>
              <p className="mt-2">
                <strong>注意：</strong>任何知道这条链接的人都能抢先认领。如果链接可能被别人看到过，请先“换码”并重写卡片，再转让。
              </p>
            </>
          }
          confirmLabel="确认转让"
        />
      </Section>

      <Section title="删除卡片" tone="danger" description="卡片链接永久失效，芯片需要重新写入别的链接才能再用。">
        <ActionForm
          action={deleteCard}
          hidden={idField}
          label="删除卡片"
          variant="danger"
          confirm="删除后无法恢复，碰这张卡会显示“找不到卡片”。"
          confirmLabel="永久删除"
        />
      </Section>
        </div>
      </details>
    </div>
  );
}
