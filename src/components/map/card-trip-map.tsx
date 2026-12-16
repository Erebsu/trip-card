"use client";

import { useState } from "react";
import { formatDayDate } from "@/lib/itinerary";
import {
  buildNavigationLinks,
  buildRouteNavigationLinks,
  buildServiceLinks,
  formatDistance,
  formatDuration,
  routeModeLabel,
  type PlaceSummary,
  type TripDaySummary,
  type TripRouteSummary,
} from "@/lib/maps/types";
import { PlaceLandmarkBadge } from "./landmark-icon";
import { TripMap, type MapPublicConfig } from "./trip-map";

/**
 * Interactive postcard map + landmark list + day-tabbed itinerary for /c/[token].
 * Clicking any landmark or itinerary stop lights up its icon on the map.
 */
export function CardTripMap({
  places,
  days = [],
  routes = [],
  config,
}: {
  places: PlaceSummary[];
  days?: TripDaySummary[];
  routes?: TripRouteSummary[];
  config: MapPublicConfig;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(places[0]?.id ?? null);
  const [activeDay, setActiveDay] = useState<string>("all");
  const [tab, setTab] = useState<"itinerary" | "places">(days.length > 0 ? "itinerary" : "places");

  if (places.length === 0 && days.length === 0) return null;

  const placeById = new Map(places.map((p) => [p.id, p]));
  const placeIndexById = new Map(places.map((p, idx) => [p.id, idx]));

  const visibleDays = activeDay === "all" ? days : days.filter((d) => d.id === activeDay);

  return (
    <div className="flex flex-col gap-6">
      {places.length > 0 && (
        <section className="tc-rise flex flex-col gap-3">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-serif text-xl font-semibold">足迹地图</h2>
            <span className="text-xs text-ink-soft">点击地标图标可点亮并导航</span>
          </div>
          <TripMap
            places={places}
            routes={routes}
            config={config}
            selectedPlaceId={selectedId}
            onSelectPlace={setSelectedId}
            heightClass="h-[340px] sm:h-[420px]"
          />
        </section>
      )}

      {/* Segmented switcher when both itinerary days and places exist */}
      {days.length > 0 && places.length > 0 && (
        <div className="flex items-center justify-between gap-3">
          <div className="inline-flex rounded-full border border-line bg-paper-raised p-1 text-xs shadow-xs">
            <button
              type="button"
              onClick={() => setTab("itinerary")}
              className={`rounded-full px-4 py-1.5 font-semibold transition ${
                tab === "itinerary" ? "bg-accent text-accent-ink shadow-xs" : "text-ink-soft hover:text-ink"
              }`}
            >
              每日行程（{days.length} 天）
            </button>
            <button
              type="button"
              onClick={() => setTab("places")}
              className={`rounded-full px-4 py-1.5 font-semibold transition ${
                tab === "places" ? "bg-accent text-accent-ink shadow-xs" : "text-ink-soft hover:text-ink"
              }`}
            >
              全部地标（{places.length}）
            </button>
          </div>
        </div>
      )}

      {/* Daily itinerary timeline with Day pill tabs */}
      {tab === "itinerary" && days.length > 0 && (
        <section className="tc-rise flex flex-col gap-4">
          {days.length > 1 && (
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setActiveDay("all")}
                className={`shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition ${
                  activeDay === "all"
                    ? "border-ink bg-ink text-paper-raised"
                    : "border-line bg-paper-raised text-ink-soft hover:text-ink"
                }`}
              >
                全部日程
              </button>
              {days.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setActiveDay(d.id)}
                  className={`shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition ${
                    activeDay === d.id
                      ? "border-ink bg-ink text-paper-raised"
                      : "border-line bg-paper-raised text-ink-soft hover:text-ink"
                  }`}
                >
                  Day {d.dayIndex}
                  {d.title ? ` · ${d.title.slice(0, 8)}` : ""}
                </button>
              ))}
            </div>
          )}

          <div className="flex flex-col gap-4">
            {visibleDays.map((day) => {
              const dateLabel = formatDayDate(day.tripDate);
              return (
                <div key={day.id} className="tc-card flex flex-col gap-4 rounded-2xl p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
                    <div className="flex flex-wrap items-baseline gap-2.5">
                      <span className="rounded-full bg-accent/10 px-2.5 py-0.5 font-mono text-xs font-bold text-accent">
                        DAY {String(day.dayIndex).padStart(2, "0")}
                      </span>
                      {day.title && <h3 className="font-serif text-lg font-semibold">{day.title}</h3>}
                    </div>
                    {dateLabel && <span className="text-xs text-ink-soft">{dateLabel}</span>}
                  </div>

                  {day.summary && (
                    <p className="text-sm leading-relaxed whitespace-pre-wrap text-ink-soft">{day.summary}</p>
                  )}

                  {day.items.length === 0 ? (
                    <p className="text-xs text-ink-soft">这一天暂时没有安排。</p>
                  ) : (
                    <ol className="flex flex-col gap-3">
                      {day.items.map((item, idx) => {
                        const place = item.placeId ? placeById.get(item.placeId) ?? null : null;
                        const placeIdx = place ? placeIndexById.get(place.id) : undefined;
                        const lit = Boolean(place && place.id === selectedId);
                        const nextItem = day.items[idx + 1];
                        const nextPlace = nextItem?.placeId ? placeById.get(nextItem.placeId) ?? null : null;
                        const route =
                          place && nextPlace && place.id !== nextPlace.id
                            ? routes.find((r) => r.fromPlaceId === place.id && r.toPlaceId === nextPlace.id) ?? null
                            : null;
                        const placeNav = place ? buildNavigationLinks(place) : [];
                        const placeServices = place ? buildServiceLinks(place) : [];
                        const legNav =
                          place && nextPlace && place.id !== nextPlace.id
                            ? buildRouteNavigationLinks(place, nextPlace, route?.mode ?? "driving")
                            : [];

                        return (
                          <li key={item.id} className="flex flex-col gap-2.5">
                            <div
                              className={`rounded-xl border p-3.5 transition ${
                                lit
                                  ? "border-accent bg-accent/[0.04] shadow-xs"
                                  : "border-line bg-paper/70 hover:border-ink-soft/60"
                              }`}
                            >
                              <div className="flex items-start gap-3">
                                {place ? (
                                  <button
                                    type="button"
                                    onClick={() => setSelectedId(place.id)}
                                    title="在地图上点亮"
                                    className="shrink-0"
                                  >
                                    <PlaceLandmarkBadge
                                      name={place.name}
                                      category={place.category}
                                      index={placeIdx}
                                      lit={lit}
                                    />
                                  </button>
                                ) : (
                                  <span className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-xl border border-line bg-paper-raised font-mono text-xs font-semibold text-ink-soft">
                                    {idx + 1}
                                  </span>
                                )}
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    {item.startTime && (
                                      <span className="rounded-md bg-ink/8 px-1.5 py-0.5 font-mono text-xs font-semibold text-ink">
                                        {item.startTime}
                                      </span>
                                    )}
                                    {place ? (
                                      <button
                                        type="button"
                                        onClick={() => setSelectedId(place.id)}
                                        className="text-left font-serif text-base font-semibold hover:text-accent"
                                      >
                                        {item.title}
                                      </button>
                                    ) : (
                                      <span className="font-serif text-base font-semibold">{item.title}</span>
                                    )}
                                    {item.durationMinutes && (
                                      <span className="text-xs text-ink-soft">约 {item.durationMinutes} 分钟</span>
                                    )}
                                  </div>
                                  {place?.address && (
                                    <p className="mt-0.5 text-xs text-ink-soft">{place.address}</p>
                                  )}
                                  {item.note && (
                                    <p className="mt-1.5 text-sm leading-relaxed whitespace-pre-wrap text-ink-soft">
                                      {item.note}
                                    </p>
                                  )}
                                  {(placeNav.length > 0 || placeServices.length > 0) && (
                                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-xs">
                                      {placeNav.map((link) => (
                                        <a
                                          key={link.id}
                                          href={link.url}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="rounded-full border border-line bg-paper-raised px-2.5 py-0.5 font-medium text-ink hover:border-accent hover:text-accent"
                                        >
                                          {link.label}
                                        </a>
                                      ))}
                                      {placeServices.map((svc) => (
                                        <a
                                          key={svc.id}
                                          href={svc.url}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="rounded-full border border-accent/25 bg-accent/6 px-2.5 py-0.5 font-medium text-accent hover:bg-accent hover:text-accent-ink"
                                        >
                                          {svc.label} ↗
                                        </a>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>

                            {place && nextPlace && place.id !== nextPlace.id && (
                              <div className="ml-4 flex flex-wrap items-center justify-between gap-2 border-l-2 border-dashed border-accent/35 pl-4 py-1 text-xs">
                                <span className="text-ink-soft">
                                  {route ? (
                                    <>
                                      <strong className="font-medium text-ink">
                                        {routeModeLabel[route.mode]} · {formatDistance(route.distanceMeters)} ·{" "}
                                        {formatDuration(route.durationSeconds)}
                                      </strong>
                                      <span className="ml-1">
                                        （{route.provider === "amap" ? "高德" : route.provider}）
                                      </span>
                                    </>
                                  ) : (
                                    <>下一站：{nextPlace.name}</>
                                  )}
                                </span>
                                <div className="flex flex-wrap items-center gap-2">
                                  {legNav.map((link) => (
                                    <a
                                      key={link.id}
                                      href={link.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="font-medium text-accent hover:underline"
                                    >
                                      {link.label} →
                                    </a>
                                  ))}
                                </div>
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ol>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Places list view (when no itinerary days or user switches to Places tab) */}
      {(tab === "places" || days.length === 0) && places.length > 0 && (
        <section className="tc-rise flex flex-col gap-3">
          {days.length === 0 && <h2 className="font-serif text-xl font-semibold">点亮的地标</h2>}
          <ol className="grid gap-3 sm:grid-cols-2">
            {places.map((place, index) => {
              const selected = place.id === selectedId;
              const navLinks = buildNavigationLinks(place);
              const serviceLinks = buildServiceLinks(place);
              return (
                <li
                  key={place.id}
                  className={`tc-card flex flex-col justify-between gap-3 rounded-2xl p-4 transition ${
                    selected ? "ring-2 ring-accent/60" : "hover:border-ink-soft"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedId(place.id)}
                    className="flex w-full items-start gap-3 text-left"
                  >
                    <PlaceLandmarkBadge
                      name={place.name}
                      category={place.category}
                      index={index}
                      lit={selected}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block font-serif text-base font-semibold break-words">
                        {place.name}
                      </span>
                      {place.address && (
                        <span className="mt-0.5 block text-xs text-ink-soft break-words">
                          {place.address}
                        </span>
                      )}
                    </span>
                  </button>
                  {place.note && (
                    <p className="text-sm leading-relaxed whitespace-pre-wrap text-ink-soft">{place.note}</p>
                  )}
                  <div className="flex flex-wrap items-center gap-1.5 border-t border-line/70 pt-2.5 text-xs">
                    {navLinks.map((link) => (
                      <a
                        key={link.id}
                        href={link.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-full border border-line bg-paper px-2.5 py-0.5 font-medium text-ink hover:border-accent hover:text-accent"
                      >
                        {link.label} →
                      </a>
                    ))}
                    {serviceLinks.map((svc) => (
                      <a
                        key={svc.id}
                        href={svc.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-full border border-accent/25 bg-accent/6 px-2.5 py-0.5 font-medium text-accent hover:bg-accent hover:text-accent-ink"
                      >
                        {svc.label} ↗
                      </a>
                    ))}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      )}
    </div>
  );
}
