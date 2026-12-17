import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { MiniPostcardBanner } from "@/components/postcard-art";
import { isSupabaseConfigured } from "@/lib/env";
import { publicStorageUrl } from "@/lib/storage";
import { createClient } from "@/lib/supabase/server";
import { formatDateRange } from "@/lib/trips";

export const metadata: Metadata = {
  title: "旅行者主页",
};

type PublicProfile = {
  username: string;
  display_name: string | null;
  bio: string | null;
  avatar_path: string | null;
  trips: Array<{
    id: string;
    title: string;
    destination: string | null;
    start_date: string | null;
    end_date: string | null;
    cover_path: string | null;
    postcard_style?: string | null;
  }>;
};

export default function PublicProfilePage({ params }: PageProps<"/u/[username]">) {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col">
      <Suspense fallback={<p className="py-16 text-center text-ink-soft">加载旅行者主页…</p>}>
        {params.then(({ username }) => (
          <TravelerProfile username={username} />
        ))}
      </Suspense>
    </div>
  );
}

async function TravelerProfile({ username }: { username: string }) {
  if (!isSupabaseConfigured() || !/^[a-z0-9_]{3,30}$/i.test(username)) notFound();

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_public_profile", { p_username: username });
  if (error || !data) notFound();

  const profile = data as PublicProfile;
  const avatar = publicStorageUrl("avatars", profile.avatar_path);
  const name = profile.display_name ?? profile.username;

  return (
    <div className="flex flex-col gap-8">
      <header className="tc-card tc-rise flex flex-col items-center gap-4 rounded-3xl p-7 text-center sm:flex-row sm:text-left">
        {avatar ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={avatar}
            alt=""
            referrerPolicy="no-referrer"
            className="size-20 shrink-0 rounded-full border-2 border-line object-cover"
          />
        ) : (
          <span
            aria-hidden
            className="grid size-20 shrink-0 place-items-center rounded-full border border-line bg-paper font-serif text-2xl font-semibold text-accent"
          >
            {name.slice(0, 1).toUpperCase()}
          </span>
        )}
        <div className="flex flex-col gap-1">
          <p className="font-mono text-xs text-ink-soft">@{profile.username}</p>
          <h1 className="font-serif text-3xl font-semibold">{name}</h1>
          {profile.bio && <p className="mt-1 max-w-2xl text-sm leading-relaxed text-ink-soft">{profile.bio}</p>}
        </div>
      </header>

      <section className="flex flex-col gap-4">
        <h2 className="font-serif text-xl font-semibold">公开的旅行明信片（{profile.trips.length}）</h2>
        {profile.trips.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-line px-6 py-10 text-center text-sm text-ink-soft">
            这位旅行者暂时还没有公开的旅行。
          </p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2">
            {profile.trips.map((t) => {
              const cover = publicStorageUrl("trip-media", t.cover_path);
              const dates = formatDateRange(t.start_date, t.end_date);
              return (
                <li key={t.id}>
                  <Link
                    href={`/t/${t.id}`}
                    className="tc-card group flex h-full flex-col overflow-hidden rounded-3xl transition hover:-translate-y-1 hover:border-accent"
                  >
                    {cover ? (
                      <div className="relative h-32 w-full overflow-hidden bg-ink/10">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={cover} alt="" referrerPolicy="no-referrer" className="size-full object-cover" />
                      </div>
                    ) : (
                      <MiniPostcardBanner destination={t.destination} title={t.title} style={t.postcard_style} />
                    )}
                    <div className="flex flex-1 flex-col justify-between gap-2 p-5">
                      <span className="font-serif text-xl font-semibold group-hover:text-accent">{t.title}</span>
                      <span className="text-xs text-ink-soft">
                        {[t.destination, dates].filter(Boolean).join(" · ") || "查看旅行明信片 →"}
                      </span>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
