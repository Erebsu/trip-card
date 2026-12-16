import type { Metadata } from "next";
import { Suspense } from "react";
import { PublicTripPostcard, type PublicTripPayload } from "@/components/public-trip-postcard";
import { isCardTokenFormat } from "@/lib/cards";
import { isSupabaseConfigured, mapPublicEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

// Share links are bearer URLs: never index and never leak via Referer.
export const metadata: Metadata = {
  title: "分享的旅行明信片",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function SharedTripPage({ params }: PageProps<"/s/[token]">) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col">
      <Suspense fallback={<p className="py-16 text-center text-ink-soft">正在打开分享的旅行明信片…</p>}>
        {params.then(({ token }) => (
          <SharedTrip token={token} />
        ))}
      </Suspense>
    </div>
  );
}

async function SharedTrip({ token }: { token: string }) {
  if (!isSupabaseConfigured() || !isCardTokenFormat(token)) {
    return <SharedUnavailable />;
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_shared_trip", { p_token: token });
  if (error || !data) return <SharedUnavailable />;

  return (
    <PublicTripPostcard
      trip={data as PublicTripPayload}
      mapConfig={mapPublicEnv()}
      eyebrow="SHARED POSTCARD"
      footerText="Trip Card 旅行明信片 · 通过分享链接浏览"
    />
  );
}

function SharedUnavailable() {
  return (
    <section className="tc-card tc-rise mx-auto my-10 flex w-full max-w-md flex-col items-center gap-3 rounded-3xl px-6 py-12 text-center">
      <span aria-hidden className="tc-led inline-block size-3 rounded-full bg-accent" />
      <h1 className="font-serif text-2xl font-semibold">分享链接不可用</h1>
      <p className="text-sm leading-relaxed text-ink-soft">
        这条分享链接可能已关闭、已重新生成，或者作者把旅行设为了“私密”。
      </p>
    </section>
  );
}
