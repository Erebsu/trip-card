import { formatDayDate } from "@/lib/itinerary";
import {
  buildNavigationLinks,
  buildRouteNavigationLinks,
  formatDistance,
  formatDuration,
  routeModeLabel,
  type PlaceSummary,
  type TripDaySummary,
  type TripRouteSummary,
} from "@/lib/maps/types";

/** Read-only daily itinerary & real route navigation shown on the NFC card homepage. */
export function CardItinerary({
  days,
  places,
  routes,
}: {
  days: TripDaySummary[];
  places: PlaceSummary[];
  routes: TripRouteSummary[];
}) {
  if (days.length === 0) return null;
  const placeById = new Map(places.map((p) => [p.id, p]));

  return (
    <section className="flex flex-col gap-5 border-t border-line pt-6">
      <h2 className="font-serif text-xl font-semibold">每日行程</h2>
      <div className="flex flex-col gap-5">
        {days.map((day) => {
          const dateLabel = formatDayDate(day.tripDate);
          return (
            <div key={day.id} className="flex flex-col gap-3 rounded-lg border border-line bg-paper-raised p-4">
              <div className="flex flex-wrap items-baseline gap-2 border-b border-line pb-2">
                <span className="font-serif text-base font-semibold text-accent">第 {day.dayIndex} 天</span>
                {day.title && <span className="font-medium">{day.title}</span>}
                {dateLabel && <span className="text-xs text-ink-soft">{dateLabel}</span>}
              </div>
              {day.summary && <p className="text-sm whitespace-pre-wrap text-ink-soft">{day.summary}</p>}
              {day.items.length === 0 ? (
                <p className="text-xs text-ink-soft">暂无具体安排。</p>
              ) : (
                <ol className="flex flex-col gap-2.5">
                  {day.items.map((item, idx) => {
                    const place = item.placeId ? placeById.get(item.placeId) ?? null : null;
                    const nextItem = day.items[idx + 1];
                    const nextPlace = nextItem?.placeId ? placeById.get(nextItem.placeId) ?? null : null;
                    const route =
                      place && nextPlace && place.id !== nextPlace.id
                        ? routes.find((r) => r.fromPlaceId === place.id && r.toPlaceId === nextPlace.id) ?? null
                        : null;
                    const placeNav = place ? buildNavigationLinks(place) : [];
                    const legNav =
                      place && nextPlace && place.id !== nextPlace.id
                        ? buildRouteNavigationLinks(place, nextPlace, route?.mode ?? "driving")
                        : [];

                    return (
                      <li key={item.id} className="flex flex-col gap-2">
                        <div className="rounded-md border border-line bg-paper p-3">
                          <div className="flex flex-wrap items-center gap-2">
                            {item.startTime && (
                              <span className="rounded bg-accent/10 px-1.5 py-0.5 font-mono text-xs font-semibold text-accent">
                                {item.startTime}
                              </span>
                            )}
                            <span className="font-medium break-words">{item.title}</span>
                            {item.durationMinutes && (
                              <span className="text-xs text-ink-soft">约 {item.durationMinutes} 分钟</span>
                            )}
                          </div>
                          {place?.address && <p className="mt-0.5 text-xs text-ink-soft">{place.address}</p>}
                          {item.note && <p className="mt-1 text-sm whitespace-pre-wrap text-ink-soft">{item.note}</p>}
                          {placeNav.length > 0 && (
                            <div className="mt-1.5 flex flex-wrap items-center gap-2.5 text-xs">
                              <span className="text-ink-soft">去这里：</span>
                              {placeNav.map((link) => (
                                <a
                                  key={link.id}
                                  href={link.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="font-medium text-accent hover:underline"
                                >
                                  {link.label}
                                </a>
                              ))}
                            </div>
                          )}
                        </div>

                        {place && nextPlace && place.id !== nextPlace.id && (
                          <div className="ml-4 flex flex-col gap-1 border-l-2 border-dashed border-line pl-3 text-xs text-ink-soft">
                            {route ? (
                              <p className="text-ink">
                                {routeModeLabel[route.mode]}：{formatDistance(route.distanceMeters)} ·{" "}
                                {formatDuration(route.durationSeconds)}
                                <span className="ml-1 text-ink-soft">
                                  （{route.provider === "amap" ? "高德路线" : route.provider}）
                                </span>
                              </p>
                            ) : (
                              <p>前往下一站：{nextPlace.name}</p>
                            )}
                            <div className="flex flex-wrap items-center gap-2.5">
                              <span>路线导航：</span>
                              {legNav.map((link) => (
                                <a
                                  key={link.id}
                                  href={link.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="font-medium text-accent hover:underline"
                                >
                                  {link.label}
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
  );
}
