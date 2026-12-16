"use client";

import { useActionState, useState } from "react";
import {
  addItineraryItem,
  addTripDay,
  deleteItineraryItem,
  deleteTripDay,
  deleteTripRoute,
  fetchTripRoute,
  moveItineraryItem,
  updateTripDay,
} from "@/app/trips/itinerary-actions";
import { FormMessage, SubmitButton, useEditFormAction } from "@/components/form";
import { initialFormState } from "@/lib/form-state";
import { addCalendarDays, formatDayDate } from "@/lib/itinerary";
import {
  ROUTE_MODES,
  buildNavigationLinks,
  buildRouteNavigationLinks,
  formatDistance,
  formatDuration,
  routeModeLabel,
  type ItineraryItemSummary,
  type PlaceSummary,
  type RouteMode,
  type TripDaySummary,
  type TripRouteSummary,
} from "@/lib/maps/types";

export function TripItineraryPanel({
  tripId,
  startDate,
  days,
  places,
  routes,
  canEdit,
}: {
  tripId: string;
  startDate: string | null;
  days: TripDaySummary[];
  places: PlaceSummary[];
  routes: TripRouteSummary[];
  canEdit: boolean;
}) {
  const placeById = new Map(places.map((p) => [p.id, p]));
  const [addDayState, addDayAction] = useActionState(addTripDay, initialFormState);
  const suggestedNextDate = addCalendarDays(startDate, days.length);

  return (
    <div className="flex flex-col gap-5">
      {days.length === 0 ? (
        <p className="text-sm text-ink-soft">
          还没有安排每日行程。{canEdit && "点下方“添加一天”开始按天组织景点和路线。"}
        </p>
      ) : (
        <div className="flex flex-col gap-5">
          {days.map((day) => (
            <DayCard
              key={day.id}
              tripId={tripId}
              day={day}
              places={places}
              placeById={placeById}
              routes={routes}
              canEdit={canEdit}
            />
          ))}
        </div>
      )}

      {canEdit && (
        <div className="rounded-lg border border-line bg-paper-raised p-4">
          <FormMessage state={addDayState} />
          <form action={addDayAction} className="flex flex-col gap-3">
            <input type="hidden" name="tripId" value={tripId} />
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">添加第 {days.length + 1} 天</h3>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-xs">
                <span className="text-ink-soft">当天主题（可选）</span>
                <input
                  name="title"
                  maxLength={120}
                  placeholder="例如：中轴线与胡同漫步"
                  className="rounded-md border border-line bg-paper px-3 py-2 text-sm outline-none focus:border-accent"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs">
                <span className="text-ink-soft">日期（可选）</span>
                <input
                  name="tripDate"
                  type="date"
                  defaultValue={suggestedNextDate}
                  key={suggestedNextDate}
                  className="rounded-md border border-line bg-paper px-3 py-2 text-sm outline-none focus:border-accent"
                />
              </label>
            </div>
            <div>
              <SubmitButton>添加第 {days.length + 1} 天</SubmitButton>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function DayCard({
  tripId,
  day,
  places,
  placeById,
  routes,
  canEdit,
}: {
  tripId: string;
  day: TripDaySummary;
  places: PlaceSummary[];
  placeById: Map<string, PlaceSummary>;
  routes: TripRouteSummary[];
  canEdit: boolean;
}) {
  const [editDayState, onEditDaySubmit, editDayPending] = useEditFormAction(updateTripDay, initialFormState);
  const [delDayState, delDayAction] = useActionState(deleteTripDay, initialFormState);
  const dateLabel = formatDayDate(day.tripDate);

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-line bg-paper-raised p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-2.5">
        <div className="flex flex-wrap items-baseline gap-2">
          <span className="font-serif text-base font-semibold text-accent">第 {day.dayIndex} 天</span>
          {day.title && <span className="font-medium">{day.title}</span>}
          {dateLabel && <span className="text-xs text-ink-soft">{dateLabel}</span>}
        </div>
        {canEdit && (
          <details className="text-xs">
            <summary className="cursor-pointer text-ink-soft select-none hover:text-ink">编辑当天</summary>
            <div className="mt-2 flex flex-col gap-3 rounded-md border border-line bg-paper p-3">
              <FormMessage state={editDayState} />
              <FormMessage state={delDayState} />
              <form onSubmit={onEditDaySubmit} className="flex flex-col gap-2.5">
                <input type="hidden" name="id" value={day.id} />
                <input type="hidden" name="tripId" value={tripId} />
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <label className="flex flex-col gap-1">
                    <span className="text-ink-soft">主题</span>
                    <input
                      name="title"
                      defaultValue={day.title ?? ""}
                      maxLength={120}
                      className="rounded border border-line bg-paper-raised px-2.5 py-1.5 text-sm outline-none focus:border-accent"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-ink-soft">日期</span>
                    <input
                      name="tripDate"
                      type="date"
                      defaultValue={day.tripDate ?? ""}
                      className="rounded border border-line bg-paper-raised px-2.5 py-1.5 text-sm outline-none focus:border-accent"
                    />
                  </label>
                </div>
                <label className="flex flex-col gap-1">
                  <span className="text-ink-soft">当日小结</span>
                  <textarea
                    name="summary"
                    defaultValue={day.summary ?? ""}
                    maxLength={1000}
                    rows={2}
                    className="rounded border border-line bg-paper-raised px-2.5 py-1.5 text-sm outline-none focus:border-accent"
                  />
                </label>
                <div>
                  <SubmitButton pending={editDayPending}>保存</SubmitButton>
                </div>
              </form>
              <form action={delDayAction} className="border-t border-line pt-2.5">
                <input type="hidden" name="id" value={day.id} />
                <input type="hidden" name="tripId" value={tripId} />
                <SubmitButton variant="danger">删除这一天</SubmitButton>
              </form>
            </div>
          </details>
        )}
      </div>

      {day.summary && <p className="text-sm whitespace-pre-wrap text-ink-soft">{day.summary}</p>}

      {day.items.length === 0 ? (
        <p className="text-xs text-ink-soft">这一天还没有具体安排。</p>
      ) : (
        <ol className="flex flex-col gap-2">
          {day.items.map((item, idx) => {
            const place = item.placeId ? placeById.get(item.placeId) ?? null : null;
            const nextItem = day.items[idx + 1];
            const nextPlace = nextItem?.placeId ? placeById.get(nextItem.placeId) ?? null : null;
            const matchingRoutes =
              place && nextPlace && place.id !== nextPlace.id
                ? routes.filter((r) => r.fromPlaceId === place.id && r.toPlaceId === nextPlace.id)
                : [];

            return (
              <li key={item.id} className="flex flex-col gap-2">
                <ItineraryItemRow
                  tripId={tripId}
                  dayId={day.id}
                  item={item}
                  place={place}
                  index={idx}
                  total={day.items.length}
                  canEdit={canEdit}
                />
                {place && nextPlace && place.id !== nextPlace.id && (
                  <RouteLegBar
                    tripId={tripId}
                    dayId={day.id}
                    from={place}
                    to={nextPlace}
                    savedRoutes={matchingRoutes}
                    canEdit={canEdit}
                  />
                )}
              </li>
            );
          })}
        </ol>
      )}

      {canEdit && <AddItemForm tripId={tripId} dayId={day.id} places={places} />}
    </div>
  );
}

function ItineraryItemRow({
  tripId,
  dayId,
  item,
  place,
  index,
  total,
  canEdit,
}: {
  tripId: string;
  dayId: string;
  item: ItineraryItemSummary;
  place: PlaceSummary | null;
  index: number;
  total: number;
  canEdit: boolean;
}) {
  const [, moveAction] = useActionState(moveItineraryItem, initialFormState);
  const [, deleteAction] = useActionState(deleteItineraryItem, initialFormState);
  const navLinks = place ? buildNavigationLinks(place) : [];

  return (
    <div className="flex flex-col gap-1.5 rounded-md border border-line bg-paper p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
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
          {item.note && <p className="mt-1 text-xs whitespace-pre-wrap text-ink-soft">{item.note}</p>}
        </div>

        {canEdit && (
          <div className="flex shrink-0 items-center gap-1">
            <form action={moveAction}>
              <input type="hidden" name="id" value={item.id} />
              <input type="hidden" name="dayId" value={dayId} />
              <input type="hidden" name="tripId" value={tripId} />
              <input type="hidden" name="direction" value="up" />
              <button
                type="submit"
                disabled={index === 0}
                aria-label="上移"
                className="rounded border border-line px-1.5 py-0.5 text-xs text-ink-soft hover:border-ink-soft disabled:opacity-30"
              >
                ↑
              </button>
            </form>
            <form action={moveAction}>
              <input type="hidden" name="id" value={item.id} />
              <input type="hidden" name="dayId" value={dayId} />
              <input type="hidden" name="tripId" value={tripId} />
              <input type="hidden" name="direction" value="down" />
              <button
                type="submit"
                disabled={index === total - 1}
                aria-label="下移"
                className="rounded border border-line px-1.5 py-0.5 text-xs text-ink-soft hover:border-ink-soft disabled:opacity-30"
              >
                ↓
              </button>
            </form>
            <form action={deleteAction}>
              <input type="hidden" name="id" value={item.id} />
              <input type="hidden" name="tripId" value={tripId} />
              <button
                type="submit"
                aria-label="删除行程"
                className="rounded border border-danger/40 px-1.5 py-0.5 text-xs text-danger hover:bg-danger/10"
              >
                ×
              </button>
            </form>
          </div>
        )}
      </div>

      {navLinks.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-ink-soft">单点导航：</span>
          {navLinks.map((link) => (
            <a
              key={link.id}
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-accent hover:underline"
            >
              {link.label}
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

function RouteLegBar({
  tripId,
  dayId,
  from,
  to,
  savedRoutes,
  canEdit,
}: {
  tripId: string;
  dayId: string;
  from: PlaceSummary;
  to: PlaceSummary;
  savedRoutes: TripRouteSummary[];
  canEdit: boolean;
}) {
  const [mode, setMode] = useState<RouteMode>(savedRoutes[0]?.mode ?? "driving");
  const [fetchState, fetchAction] = useActionState(fetchTripRoute, initialFormState);
  const [, deleteAction] = useActionState(deleteTripRoute, initialFormState);

  const activeRoute = savedRoutes.find((r) => r.mode === mode) ?? savedRoutes[0] ?? null;
  const dirLinks = buildRouteNavigationLinks(from, to, activeRoute?.mode ?? mode);

  return (
    <div className="ml-4 flex flex-col gap-1.5 border-l-2 border-dashed border-line pl-3 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        {activeRoute ? (
          <>
            <span className="font-medium text-ink">
              {routeModeLabel[activeRoute.mode]}：{formatDistance(activeRoute.distanceMeters)} ·{" "}
              {formatDuration(activeRoute.durationSeconds)}
            </span>
            <span className="text-ink-soft">（来源：{activeRoute.provider === "amap" ? "高德" : activeRoute.provider}）</span>
            {canEdit && (
              <form action={deleteAction} className="inline">
                <input type="hidden" name="id" value={activeRoute.id} />
                <input type="hidden" name="tripId" value={tripId} />
                <button type="submit" className="text-ink-soft underline hover:text-danger">
                  清除
                </button>
              </form>
            )}
          </>
        ) : (
          <span className="text-ink-soft">未规划此段真实路线</span>
        )}
      </div>

      {canEdit && (
        <form action={fetchAction} className="flex flex-wrap items-center gap-1.5">
          <input type="hidden" name="tripId" value={tripId} />
          <input type="hidden" name="dayId" value={dayId} />
          <input type="hidden" name="fromPlaceId" value={from.id} />
          <input type="hidden" name="toPlaceId" value={to.id} />
          <select
            name="mode"
            value={mode}
            onChange={(e) => setMode(e.target.value as RouteMode)}
            aria-label="出行方式"
            className="rounded border border-line bg-paper px-2 py-1 text-xs outline-none focus:border-accent"
          >
            {ROUTE_MODES.map((m) => (
              <option key={m} value={m}>
                {routeModeLabel[m]}
              </option>
            ))}
          </select>
          <SubmitButton variant="quiet">{activeRoute ? "更新路线" : "获取真实路线"}</SubmitButton>
        </form>
      )}

      {fetchState.message && !fetchState.ok && (
        <p className="text-danger">{fetchState.message}</p>
      )}

      <div className="flex flex-wrap items-center gap-2 text-ink-soft">
        <span>手机导航：</span>
        {dirLinks.map((link) => (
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
  );
}

function AddItemForm({
  tripId,
  dayId,
  places,
}: {
  tripId: string;
  dayId: string;
  places: PlaceSummary[];
}) {
  const [state, action] = useActionState(addItineraryItem, initialFormState);
  const [selectedPlaceId, setSelectedPlaceId] = useState("");
  const [title, setTitle] = useState("");

  function handlePlaceChange(nextId: string) {
    setSelectedPlaceId(nextId);
    if (nextId) {
      const p = places.find((x) => x.id === nextId);
      if (p) setTitle(p.name);
    }
  }

  return (
    <details className="border-t border-line pt-2.5 text-xs">
      <summary className="cursor-pointer font-semibold text-accent select-none hover:underline">
        + 添加一项安排
      </summary>
      <form action={action} className="mt-2.5 flex flex-col gap-2.5 rounded-md border border-line bg-paper p-3">
        <FormMessage state={state} />
        <input type="hidden" name="tripId" value={tripId} />
        <input type="hidden" name="dayId" value={dayId} />

        {places.length > 0 && (
          <label className="flex flex-col gap-1">
            <span className="text-ink-soft">关联已添加的地点（可选，关联后可规划路线）</span>
            <select
              name="placeId"
              value={selectedPlaceId}
              onChange={(e) => handlePlaceChange(e.target.value)}
              className="rounded border border-line bg-paper-raised px-2.5 py-1.5 text-sm outline-none focus:border-accent"
            >
              <option value="">不关联地点（仅文字安排）</option>
              {places.map((p, i) => (
                <option key={p.id} value={p.id}>
                  {i + 1}. {p.name}
                </option>
              ))}
            </select>
          </label>
        )}

        <label className="flex flex-col gap-1">
          <span className="text-ink-soft">行程名称</span>
          <input
            name="title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            maxLength={120}
            placeholder="例如：参观故宫博物院 / 乘坐高铁"
            className="rounded border border-line bg-paper-raised px-2.5 py-1.5 text-sm outline-none focus:border-accent"
          />
        </label>

        <div className="grid gap-2.5 sm:grid-cols-2">
          <label className="flex flex-col gap-1">
            <span className="text-ink-soft">开始时间（可选）</span>
            <input
              name="startTime"
              type="time"
              className="rounded border border-line bg-paper-raised px-2.5 py-1.5 text-sm outline-none focus:border-accent"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-ink-soft">预计停留分钟数（可选）</span>
            <input
              name="durationMinutes"
              type="number"
              min={1}
              max={1440}
              placeholder="例如：120"
              className="rounded border border-line bg-paper-raised px-2.5 py-1.5 text-sm outline-none focus:border-accent"
            />
          </label>
        </div>

        <label className="flex flex-col gap-1">
          <span className="text-ink-soft">备注（可选）</span>
          <input
            name="note"
            maxLength={1000}
            placeholder="例如：午门检票，带身份证"
            className="rounded border border-line bg-paper-raised px-2.5 py-1.5 text-sm outline-none focus:border-accent"
          />
        </label>

        <div>
          <SubmitButton>添加到当天</SubmitButton>
        </div>
      </form>
    </details>
  );
}
