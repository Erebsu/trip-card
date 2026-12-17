import Link from "next/link";
import { CardTripMap } from "@/components/map/card-trip-map";
import type { MapPublicConfig } from "@/components/map/trip-map";
import { PostcardHero, type PostcardThemeId } from "@/components/postcard-art";
import { PlaceKindTag, Stars } from "@/components/place-record";
import {
  buildNavigationLinks,
  buildServiceLinks,
  formatDistance,
  fromDbPlace,
  fromDbTripDay,
  fromDbTripRoute,
  type DbPlaceRow,
  type DbTripDayRow,
  type DbTripRouteRow,
} from "@/lib/maps/types";
import {
  fromDbJournalEntry,
  fromDbPhoto,
  type DbJournalEntryRow,
  type DbPhotoRow,
} from "@/lib/phase6";
import { publicStorageUrl } from "@/lib/storage";
import { formatDateRange, POSTCARD_STYLE_IDS } from "@/lib/trips";

export type PublicTripPayload = {
  id: string;
  title: string;
  destination: string | null;
  start_date: string | null;
  end_date: string | null;
  summary: string | null;
  cover_path?: string | null;
  postcard_style?: PostcardThemeId | null;
  tags?: string[] | null;
  author: { display_name: string | null; username: string | null; avatar_path: string | null };
  places?: DbPlaceRow[];
  days?: DbTripDayRow[];
  routes?: DbTripRouteRow[];
  photos?: DbPhotoRow[];
  journal_entries?: DbJournalEntryRow[];
};

/**
 * Shared travel postcard presentation rendered on /c/[token], /s/[token], and /t/[id].
 */
export function PublicTripPostcard({
  trip,
  mapConfig,
  eyebrow = "NFC POSTCARD",
  footerText = "Trip Card 实体旅行明信片 · 轻触卡片，重温旅途",
}: {
  trip: PublicTripPayload;
  mapConfig: MapPublicConfig;
  eyebrow?: string;
  footerText?: string;
}) {
  const dates = formatDateRange(trip.start_date, trip.end_date);
  const avatar = publicStorageUrl("avatars", trip.author.avatar_path);
  const coverUrl = publicStorageUrl("trip-media", trip.cover_path);
  const author = trip.author.display_name ?? trip.author.username;
  const places = (trip.places ?? []).map(fromDbPlace);
  const days = (trip.days ?? []).map((d) => fromDbTripDay(d));
  const routes = (trip.routes ?? []).map(fromDbTripRoute);
  const photos = (trip.photos ?? []).map(fromDbPhoto);
  const journals = (trip.journal_entries ?? []).map(fromDbJournalEntry);
  const totalRouteMeters = routes.reduce((acc, r) => acc + r.distanceMeters, 0);

  const placeById = new Map(places.map((p) => [p.id, p.name]));
  const dayById = new Map(days.map((d) => [d.id, `Day ${d.dayIndex}`]));
  const records = places.filter((p) => p.kind !== "sight");
  const tags = (trip.tags ?? []).filter(Boolean);
  const style = (POSTCARD_STYLE_IDS as readonly string[]).includes(trip.postcard_style ?? "")
    ? (trip.postcard_style as PostcardThemeId)
    : undefined;
  const hasStats = places.length > 0 || days.length > 0 || totalRouteMeters > 0 || photos.length > 0;

  return (
    <article className="flex flex-col gap-7">
      <PostcardHero
        title={trip.title}
        destination={trip.destination}
        dates={dates}
        coverUrl={coverUrl}
        initialTheme={style}
        summary={trip.summary ?? "旅行者还没有写下这段旅程的序言。"}
        eyebrow={eyebrow}
        badges={
          hasStats || tags.length > 0 ? (
            <>
              {tags.map((t) => (
                <span key={t} className="rounded-full bg-white/22 px-3 py-1 text-xs font-medium text-white backdrop-blur-sm">
                  #{t}
                </span>
              ))}
              {places.length > 0 && (
                <span className="rounded-full bg-black/25 px-3 py-1 text-xs font-medium text-white backdrop-blur-sm">
                  <strong>{places.length}</strong> 个点亮地标
                </span>
              )}
              {days.length > 0 && (
                <span className="rounded-full bg-black/25 px-3 py-1 text-xs font-medium text-white backdrop-blur-sm">
                  <strong>{days.length}</strong> 天行程
                </span>
              )}
              {totalRouteMeters > 0 && (
                <span className="rounded-full bg-black/25 px-3 py-1 text-xs font-medium text-white backdrop-blur-sm">
                  路线 <strong>{formatDistance(totalRouteMeters)}</strong>
                </span>
              )}
              {photos.length > 0 && (
                <span className="rounded-full bg-black/25 px-3 py-1 text-xs font-medium text-white backdrop-blur-sm">
                  <strong>{photos.length}</strong> 张照片
                </span>
              )}
            </>
          ) : undefined
        }
        footer={
          author ? (
            <div className="flex items-center justify-between gap-3 border-t border-dashed border-line pt-4 text-sm text-ink-soft">
              <div className="flex items-center gap-3">
                {avatar ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={avatar}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="size-9 rounded-full border border-line object-cover"
                  />
                ) : (
                  <span
                    aria-hidden
                    className="grid size-9 place-items-center rounded-full border border-line bg-paper font-serif text-sm font-semibold text-accent"
                  >
                    {author.slice(0, 1).toUpperCase()}
                  </span>
                )}
                <span>
                  由{" "}
                  {trip.author.username ? (
                    <Link href={`/u/${trip.author.username}`} className="font-semibold text-ink hover:text-accent hover:underline">
                      {author}
                    </Link>
                  ) : (
                    <span className="font-semibold text-ink">{author}</span>
                  )}{" "}
                  寄出并记录
                </span>
              </div>
              <span className="hidden font-mono text-[11px] tracking-widest text-ink-soft/70 sm:inline">
                TAP · TRAVEL · REMEMBER
              </span>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3 border-t border-dashed border-line pt-4 text-sm text-ink-soft">
              <span>由一位旅行者寄出并记录</span>
              <span className="hidden font-mono text-[11px] tracking-widest text-ink-soft/70 sm:inline">
                TAP · TRAVEL · REMEMBER
              </span>
            </div>
          )
        }
      />

      <CardTripMap places={places} days={days} routes={routes} config={mapConfig} />

      {records.length > 0 && (
        <section className="tc-rise flex flex-col gap-3">
          <h2 className="font-serif text-xl font-semibold">吃过 · 住过</h2>
          <ul className="grid gap-3.5 sm:grid-cols-2">
            {records.map((r) => {
              const nav = buildNavigationLinks(r)[0];
              const services = buildServiceLinks(r);
              const pics = photos.filter((ph) => ph.placeId === r.id && ph.url).slice(0, 3);
              return (
                <li key={r.id} className="tc-card flex flex-col gap-2.5 rounded-2xl p-4">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-serif text-base font-semibold break-words">{r.name}</h3>
                    <PlaceKindTag kind={r.kind} />
                  </div>
                  {(r.rating || r.price) && (
                    <p className="flex flex-wrap items-center gap-2 text-sm">
                      {r.rating ? <Stars value={r.rating} /> : null}
                      {r.price && (
                        <span className="text-ink-soft">
                          {r.kind === "eat" && !/人均/.test(r.price) ? "人均 " : ""}
                          {r.price}
                        </span>
                      )}
                    </p>
                  )}
                  {r.note && <p className="text-sm leading-relaxed whitespace-pre-wrap text-ink/90">{r.note}</p>}
                  {pics.length > 0 && (
                    <div className="grid grid-cols-3 gap-1.5">
                      {pics.map((ph) => (
                        <a key={ph.id} href={ph.url!} target="_blank" rel="noopener noreferrer" className="block aspect-square overflow-hidden rounded-lg bg-ink/5">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={ph.url!} alt={ph.caption ?? r.name} referrerPolicy="no-referrer" className="size-full object-cover" />
                        </a>
                      ))}
                    </div>
                  )}
                  {r.address && <p className="text-xs text-ink-soft break-words">{r.address}</p>}
                  <div className="mt-auto flex flex-wrap gap-1.5 pt-1 text-xs">
                    {nav && (
                      <a
                        href={nav.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-full bg-accent px-3 py-1.5 font-semibold text-accent-ink hover:opacity-90"
                      >
                        导航去这里
                      </a>
                    )}
                    {services.map((s) => (
                      <a
                        key={s.id}
                        href={s.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-full border border-accent/30 bg-accent/6 px-3 py-1.5 font-medium text-accent hover:bg-accent hover:text-accent-ink"
                      >
                        {s.label} ↗
                      </a>
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* Public Photo Gallery */}
      {photos.length > 0 && (
        <section className="tc-rise flex flex-col gap-3">
          <h2 className="font-serif text-xl font-semibold">旅途相册</h2>
          <ul className="grid gap-3.5 sm:grid-cols-2">
            {photos.map((ph) => {
              const tags = [
                ph.dayId ? dayById.get(ph.dayId) : null,
                ph.placeId ? placeById.get(ph.placeId) : null,
                ph.takenAt,
              ].filter(Boolean);
              return (
                <li key={ph.id} className="tc-card overflow-hidden rounded-2xl">
                  {ph.url && (
                    <a href={ph.url} target="_blank" rel="noopener noreferrer" className="block aspect-[4/3] overflow-hidden bg-ink/5">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={ph.url}
                        alt={ph.caption ?? "旅途照片"}
                        referrerPolicy="no-referrer"
                        className="size-full object-cover transition duration-300 hover:scale-105"
                      />
                    </a>
                  )}
                  {(ph.caption || tags.length > 0) && (
                    <div className="p-3.5">
                      {ph.caption && <p className="text-sm font-medium break-words">{ph.caption}</p>}
                      {tags.length > 0 && (
                        <p className="mt-0.5 text-xs text-ink-soft">{tags.join(" · ")}</p>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* Public Travel Journal */}
      {journals.length > 0 && (
        <section className="tc-rise flex flex-col gap-3">
          <h2 className="font-serif text-xl font-semibold">旅途手记</h2>
          <div className="flex flex-col gap-3.5">
            {journals.map((je) => {
              const tags = [
                je.dayId ? dayById.get(je.dayId) : null,
                je.placeId ? placeById.get(je.placeId) : null,
              ].filter(Boolean);
              return (
                <article key={je.id} className="tc-card rounded-2xl p-5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    {je.title && <h3 className="font-serif text-lg font-semibold">{je.title}</h3>}
                    <span className="text-xs text-ink-soft">
                      {[...tags, new Date(je.createdAt).toLocaleDateString("zh-CN")].join(" · ")}
                    </span>
                  </div>
                  <p className="mt-2.5 text-sm leading-relaxed whitespace-pre-wrap text-ink/90 sm:text-base">
                    {je.body}
                  </p>
                </article>
              );
            })}
          </div>
        </section>
      )}

      <footer className="flex items-center justify-center gap-2 py-4 text-xs text-ink-soft">
        <span aria-hidden className="tc-led inline-block size-2 rounded-full bg-accent" />
        <span>{footerText}</span>
      </footer>
    </article>
  );
}
