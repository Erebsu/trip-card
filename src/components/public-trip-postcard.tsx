import Link from "next/link";
import { CardTripMap } from "@/components/map/card-trip-map";
import type { MapPublicConfig } from "@/components/map/trip-map";
import { PlaceKindTag, Stars } from "@/components/place-record";
import { PostcardHero, type PostcardThemeId } from "@/components/postcard-art";
import { SectionHeading } from "@/components/section-heading";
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

/** "2026-12-17T08:00:00Z" -> "2026.12.17" */
function dotDate(iso: string): string {
  return iso.slice(0, 10).replace(/-/g, ".");
}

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

  const [distanceValue, distanceUnit] = formatDistance(totalRouteMeters).split(" ");
  const stats = [
    places.length > 0 && { value: String(places.length), unit: "个", label: "点亮地标" },
    days.length > 0 && { value: String(days.length), unit: "天", label: "行程" },
    totalRouteMeters > 0 && { value: distanceValue, unit: distanceUnit, label: "路线" },
    photos.length > 0 && { value: String(photos.length), unit: "张", label: "照片" },
  ].filter(Boolean) as Array<{ value: string; unit: string; label: string }>;

  const sender = (
    <div className="flex items-end justify-between gap-4 border-t border-dashed border-line pt-4">
      <div className="flex min-w-0 items-center gap-3">
        {author && avatar ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={avatar}
            alt=""
            referrerPolicy="no-referrer"
            className="size-10 shrink-0 rounded-full border-2 border-paper-raised object-cover shadow-sm ring-1 ring-line"
          />
        ) : (
          <span
            aria-hidden
            className="grid size-10 shrink-0 place-items-center rounded-full border border-line bg-paper font-serif text-base font-semibold text-accent"
          >
            {author ? author.slice(0, 1).toUpperCase() : "旅"}
          </span>
        )}
        <div className="min-w-0">
          <p className="text-[10px] font-semibold tracking-[0.22em] text-ink-soft">FROM · 寄件人</p>
          <p className="truncate font-serif text-base font-semibold">
            {author && trip.author.username ? (
              <Link href={`/u/${trip.author.username}`} className="hover:text-accent hover:underline">
                {author}
              </Link>
            ) : (
              (author ?? "一位旅行者")
            )}
          </p>
        </div>
      </div>
      <span className="hidden shrink-0 font-mono text-[10px] tracking-[0.22em] text-ink-soft/70 sm:inline">
        TAP · TRAVEL · REMEMBER
      </span>
    </div>
  );

  return (
    <article className="flex flex-col gap-9 sm:gap-11">
      <div className="flex flex-col gap-4">
        <PostcardHero
          title={trip.title}
          destination={trip.destination}
          dates={dates}
          coverUrl={coverUrl}
          initialTheme={style}
          showThemeSwitch={false}
          postmarkDate={trip.start_date}
          summary={trip.summary ?? "旅行者还没有写下这段旅程的序言。"}
          eyebrow={eyebrow}
          badges={
            tags.length > 0 ? (
              <>
                {tags.map((t) => (
                  <span
                    key={t}
                    className="rounded-full border border-white/35 bg-white/15 px-3 py-1 text-xs font-medium text-white backdrop-blur-sm"
                  >
                    #{t}
                  </span>
                ))}
              </>
            ) : undefined
          }
          footer={sender}
        />

        {stats.length > 0 && (
          <dl
            className="tc-card tc-rise grid divide-x divide-dashed divide-line overflow-hidden rounded-2xl"
            style={{ gridTemplateColumns: `repeat(${stats.length}, minmax(0, 1fr))` }}
          >
            {stats.map((s) => (
              <div key={s.label} className="flex flex-col items-center gap-0.5 px-2 py-3.5 sm:py-4">
                <dt className="order-2 text-[11px] tracking-[0.12em] text-ink-soft">{s.label}</dt>
                <dd className="order-1 flex items-baseline gap-0.5">
                  <span className="font-serif text-2xl font-semibold tabular-nums sm:text-[1.75rem]">{s.value}</span>
                  <span className="text-xs text-ink-soft">{s.unit}</span>
                </dd>
              </div>
            ))}
          </dl>
        )}
      </div>

      <CardTripMap places={places} days={days} routes={routes} config={mapConfig} />

      {records.length > 0 && (
        <section className="tc-rise flex flex-col gap-4">
          <SectionHeading kicker="EAT & STAY" title="吃过 · 住过" aside={`${records.length} 家`} />
          <ul className="grid gap-4 sm:grid-cols-2">
            {records.map((r) => {
              const nav = buildNavigationLinks(r)[0];
              const services = buildServiceLinks(r);
              const pics = photos.filter((ph) => ph.placeId === r.id && ph.url).slice(0, 3);
              const stripe = r.kind === "eat" ? "#c26a1b" : "#2d5f7c";
              return (
                <li key={r.id} className="tc-card relative flex flex-col gap-3 overflow-hidden rounded-2xl p-4 pl-5">
                  <span aria-hidden className="absolute inset-y-0 left-0 w-1.5" style={{ background: stripe }} />
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-serif text-lg leading-snug font-semibold break-words">{r.name}</h3>
                    <PlaceKindTag kind={r.kind} />
                  </div>
                  {(r.rating || r.price) && (
                    <p className="-mt-1 flex flex-wrap items-center gap-2.5 text-sm">
                      {r.rating ? <Stars value={r.rating} className="text-base" /> : null}
                      {r.price && (
                        <span className="rounded-md bg-paper px-1.5 py-0.5 text-xs font-medium text-ink-soft">
                          {r.kind === "eat" && !/人均/.test(r.price) ? "人均 " : ""}
                          {r.price}
                        </span>
                      )}
                    </p>
                  )}
                  {r.note && (
                    <p className="border-l-2 border-line pl-3 font-serif text-[15px] leading-relaxed whitespace-pre-wrap text-ink/90">
                      {r.note}
                    </p>
                  )}
                  {pics.length > 0 && (
                    <div className="grid grid-cols-3 gap-1.5">
                      {pics.map((ph) => (
                        <a
                          key={ph.id}
                          href={ph.url!}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block aspect-square overflow-hidden rounded-lg bg-ink/5"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={ph.url!}
                            alt={ph.caption ?? r.name}
                            referrerPolicy="no-referrer"
                            loading="lazy"
                            className="size-full object-cover transition duration-300 hover:scale-105"
                          />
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
                        className="rounded-full bg-ink px-3.5 py-1.5 font-semibold text-paper-raised hover:opacity-90"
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
                        className="rounded-full border border-line bg-paper-raised px-3 py-1.5 font-medium text-ink-soft hover:border-accent hover:text-accent"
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

      {photos.length > 0 && (
        <section className="tc-rise flex flex-col gap-4">
          <SectionHeading kicker="PHOTOS" title="旅途相册" aside={`${photos.length} 张`} />
          <ul className="grid grid-cols-2 gap-3 sm:gap-5">
            {photos.map((ph, i) => {
              const meta = [
                ph.dayId ? dayById.get(ph.dayId) : null,
                ph.placeId ? placeById.get(ph.placeId) : null,
                ph.takenAt,
              ].filter(Boolean);
              const feature = i === 0 && photos.length > 2;
              return (
                <li key={ph.id} className={`tc-polaroid ${feature ? "col-span-2" : ""}`}>
                  {ph.url && (
                    <a
                      href={ph.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`block overflow-hidden rounded-[2px] bg-ink/5 ${feature ? "aspect-[16/10]" : "aspect-square"}`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={ph.url}
                        alt={ph.caption ?? "旅途照片"}
                        referrerPolicy="no-referrer"
                        loading={i < 2 ? "eager" : "lazy"}
                        className="size-full object-cover"
                      />
                    </a>
                  )}
                  <div className="flex min-h-11 flex-col justify-center px-1 py-2 text-[#1b2428]">
                    {ph.caption && (
                      <p className="font-serif text-[13px] leading-snug break-words sm:text-sm">{ph.caption}</p>
                    )}
                    {meta.length > 0 && <p className="truncate text-[10.5px] text-[#596563]">{meta.join(" · ")}</p>}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {journals.length > 0 && (
        <section className="tc-rise flex flex-col gap-4">
          <SectionHeading kicker="JOURNAL" title="旅途手记" />
          <div className="flex flex-col gap-4">
            {journals.map((je) => {
              const meta = [
                je.dayId ? dayById.get(je.dayId) : null,
                je.placeId ? placeById.get(je.placeId) : null,
              ].filter(Boolean);
              return (
                <article key={je.id} className="tc-card relative overflow-hidden rounded-2xl px-5 pb-5 pt-5 sm:px-8 sm:pt-6">
                  <span
                    aria-hidden
                    className="absolute right-4 top-4 rotate-[8deg] rounded-full border-2 border-accent/45 px-2.5 py-1 font-mono text-[10px] font-bold tracking-[0.14em] text-accent/80 sm:right-6"
                  >
                    {dotDate(je.createdAt)}
                  </span>
                  {meta.length > 0 && (
                    <p className="pr-28 text-[11px] font-semibold tracking-[0.14em] text-ink-soft">{meta.join(" · ")}</p>
                  )}
                  {je.title && (
                    <h3 className={`pr-28 font-serif text-xl font-semibold ${meta.length > 0 ? "mt-1" : ""}`}>{je.title}</h3>
                  )}
                  <p
                    className={`tc-ruled font-serif text-[15px] whitespace-pre-wrap text-ink/90 sm:text-base ${
                      je.title || meta.length > 0 ? "mt-3" : "mt-8"
                    }`}
                  >
                    {je.body}
                  </p>
                </article>
              );
            })}
          </div>
        </section>
      )}

      <footer className="flex flex-col items-center gap-3 pb-2 pt-2 text-center">
        <span aria-hidden className="tc-airmail-bar h-1 w-24 rounded-full opacity-80" />
        <p className="font-serif text-sm text-ink-soft">{footerText}</p>
        <p className="font-mono text-[10px] tracking-[0.3em] text-ink-soft/60">TAP · TRAVEL · REMEMBER</p>
      </footer>
    </article>
  );
}
