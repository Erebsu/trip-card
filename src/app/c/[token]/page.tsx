import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { ClaimCardForm } from "@/app/cards/forms";
import { PublicTripPostcard, type PublicTripPayload } from "@/components/public-trip-postcard";
import { getCurrentUser } from "@/lib/auth";
import { isCardTokenFormat } from "@/lib/cards";
import { isSupabaseConfigured, mapPublicEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

// Card URLs are bearer links: keep them out of search engines and Referer
// headers (see also the headers() rule for /c/* in next.config.ts).
export const metadata: Metadata = {
  title: "旅行明信片",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function CardHomePage({ params }: PageProps<"/c/[token]">) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col">
      <Suspense fallback={<p className="py-16 text-center text-ink-soft">正在展开旅行明信片…</p>}>
        {params.then(({ token }) => (
          <CardHome token={token} />
        ))}
      </Suspense>
    </div>
  );
}

type CardPage = {
  state: "not_found" | "unclaimed" | "lost" | "revoked" | "private" | "no_trip" | "trip_private" | "ok";
  is_owner?: boolean;
  card_id?: string | null;
  card_name?: string | null;
  trip?: PublicTripPayload;
};

async function CardHome({ token }: { token: string }) {
  if (!isSupabaseConfigured()) {
    return <Message title="站点尚未配置">此实例还没有连接数据库。</Message>;
  }
  if (!isCardTokenFormat(token)) return <NotFound />;

  // Runs as the visitor: anon, or the signed-in user (owners and trip
  // members may see private content). The function returns a fixed shape.
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_card_page", { p_token: token });
  if (error || !data) {
    return <Message title="暂时打不开">服务器开小差了，请稍后再碰一次。</Message>;
  }
  const page = data as CardPage;

  const ownerBar =
    page.is_owner && page.card_id ? (
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-accent/35 bg-accent/6 px-4 py-2.5 text-sm">
        <span className="flex items-center gap-2">
          <span aria-hidden className="tc-led inline-block size-2 rounded-full bg-accent" />
          这是你的卡片{page.card_name ? `「${page.card_name}」` : ""}，只有你能看到这条提示。
        </span>
        <Link href={`/cards/${page.card_id}`} className="font-semibold text-accent hover:underline">
          管理卡片 →
        </Link>
      </div>
    ) : null;

  switch (page.state) {
    case "not_found":
      return <NotFound />;
    case "unclaimed":
      return <Unclaimed token={token} />;
    case "lost":
      return (
        <>
          {ownerBar}
          <Message title="此卡已挂失">这张卡的主人已经挂失，暂时不展示内容。</Message>
        </>
      );
    case "revoked":
      return (
        <>
          {ownerBar}
          <Message title="此卡已停用">这张卡已经停用。</Message>
        </>
      );
    case "private":
      return <Message title="这张卡没有公开">卡片主人暂时没有公开这张卡的内容。</Message>;
    case "trip_private":
      return <Message title="这段旅行是私密的">卡片主人还没有公开这段旅行。</Message>;
    case "no_trip":
      return (
        <>
          {ownerBar}
          <Message title="还没有旅行">
            {page.is_owner ? "这张卡还没有绑定旅行。去“管理卡片”里选一段旅行吧。" : "这张卡暂时没有展示旅行，过段时间再来看看。"}
          </Message>
        </>
      );
    case "ok":
      return (
        <>
          {ownerBar}
          <PublicTripPostcard trip={page.trip!} mapConfig={mapPublicEnv()} />
        </>
      );
    default:
      return <NotFound />;
  }
}

async function Unclaimed({ token }: { token: string }) {
  const user = await getCurrentUser();
  const next = encodeURIComponent(`/c/${token}`);
  return (
    <Message title="这张旅行卡还没有主人">
      <p>拿到了这张实体 NFC 卡片？认领后就能用它装下你的旅行明信片与足迹地图。</p>
      <div className="mt-6">
        {user ? (
          <ClaimCardForm token={token} />
        ) : (
          <div className="flex flex-wrap justify-center gap-3">
            <Link
              href={`/login?next=${next}`}
              className="rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-accent-ink shadow-xs hover:opacity-90"
            >
              登录后认领
            </Link>
            <Link
              href="/signup"
              className="rounded-xl border border-line bg-paper px-5 py-2.5 text-sm font-semibold hover:border-ink-soft"
            >
              注册账号
            </Link>
          </div>
        )}
      </div>
      {!user && <p className="mt-4 text-xs">注册并验证邮箱后，再碰一次卡片即可认领。</p>}
    </Message>
  );
}

function NotFound() {
  return (
    <Message title="找不到这张卡">
      链接可能已经失效（卡片被换码或删除）。如果这是你的卡，请在“我的卡片”里换码并重新写卡。
    </Message>
  );
}

function Message({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="tc-card tc-rise mx-auto my-10 flex w-full max-w-md flex-col items-center gap-4 overflow-hidden rounded-2xl text-center">
      <div className="tc-airmail-bar h-1.5 w-full" aria-hidden />
      <div className="flex flex-col items-center gap-3 px-6 py-10">
        <span aria-hidden className="tc-led inline-block size-3 rounded-full bg-accent" />
        <h1 className="font-serif text-2xl font-semibold">{title}</h1>
        <div className="text-sm leading-relaxed text-ink-soft">{children}</div>
      </div>
    </section>
  );
}
