"use client";

import { useActionState, useEffect, useState } from "react";
import { addPlace, deletePlace, movePlace, updatePlace } from "@/app/trips/place-actions";
import { FormMessage, SubmitButton, useEditFormAction } from "@/components/form";
import { initialFormState } from "@/lib/form-state";
import { toCoordSystem } from "@/lib/maps/coords";
import { searchCityFromDestination } from "@/lib/maps/destination";
import { inferLandmarkKind, LANDMARK_KINDS, LANDMARK_META, type LandmarkKind } from "@/lib/maps/landmarks";
import { coordSystemLabel, regionLabel } from "@/lib/maps/places";
import {
  buildNavigationLinks,
  buildServiceLinks,
  PLACE_KINDS,
  type PlaceKind,
  type PlaceSearchResult,
  type PlaceSummary,
  type TripRouteSummary,
} from "@/lib/maps/types";
import { PlaceKindTag, Stars } from "../place-record";
import { LandmarkIcon, PlaceLandmarkBadge } from "./landmark-icon";
import { TripMap, type MapPublicConfig } from "./trip-map";

export function TripPlacesPanel({
  tripId,
  defaultCity,
  places,
  routes = [],
  canEdit,
  mapConfig,
  hideMap = false,
  selectedPlaceId: controlledSelectedId,
  onSelectPlace: controlledOnSelect,
  pickOnMap: controlledPickOnMap,
  onTogglePickOnMap: controlledTogglePick,
  pickedPlace: controlledPickedPlace,
  pickLoading: controlledPickLoading,
  pickError: controlledPickError,
  onPickError: controlledOnPickError,
  onClearPicked: controlledClearPicked,
  onResolveCoordinate: controlledResolve,
}: {
  tripId: string;
  defaultCity?: string | null;
  places: PlaceSummary[];
  routes?: TripRouteSummary[];
  canEdit: boolean;
  mapConfig: MapPublicConfig;
  /** True inside the desktop split-screen workbench where the map lives in the left column. */
  hideMap?: boolean;
  selectedPlaceId?: string | null;
  onSelectPlace?: (id: string | null) => void;
  pickOnMap?: boolean;
  onTogglePickOnMap?: () => void;
  pickedPlace?: PlaceSearchResult | null;
  pickLoading?: boolean;
  pickError?: string | null;
  onPickError?: (msg: string | null) => void;
  onClearPicked?: () => void;
  onResolveCoordinate?: (lng: number, lat: number, coordSystem: "wgs84" | "gcj02") => Promise<void>;
}) {
  const [localSelectedId, setLocalSelectedId] = useState<string | null>(places[0]?.id ?? null);
  const [localPickOnMap, setLocalPickOnMap] = useState(false);
  const [localPickedPlace, setLocalPickedPlace] = useState<PlaceSearchResult | null>(null);
  const [localPickLoading, setLocalPickLoading] = useState(false);
  const [localPickError, setLocalPickError] = useState<string | null>(null);

  const selectedId = controlledSelectedId !== undefined ? controlledSelectedId : localSelectedId;
  const setSelectedId = controlledOnSelect ?? setLocalSelectedId;
  const pickOnMap = controlledPickOnMap !== undefined ? controlledPickOnMap : localPickOnMap;
  const togglePickOnMap = controlledTogglePick ?? (() => setLocalPickOnMap((v) => !v));
  const pickedPlace = controlledPickedPlace !== undefined ? controlledPickedPlace : localPickedPlace;
  const pickLoading = controlledPickLoading !== undefined ? controlledPickLoading : localPickLoading;
  const pickError = controlledPickError !== undefined ? controlledPickError : localPickError;
  const setPickError = controlledOnPickError ?? setLocalPickError;
  const clearPicked = controlledClearPicked ?? (() => setLocalPickedPlace(null));

  async function localResolveCoordinate(lng: number, lat: number, coordSystem: "wgs84" | "gcj02") {
    setLocalPickLoading(true);
    setLocalPickError(null);
    try {
      const params = new URLSearchParams({ lng: String(lng), lat: String(lat), coordSystem });
      const res = await fetch(`/api/maps/regeo?${params.toString()}`, { cache: "no-store" });
      const data = (await res.json()) as { error?: string; place?: PlaceSearchResult };
      if (!res.ok || !data.place) {
        setLocalPickError(data.error ?? "暂时无法识别该位置。");
        return;
      }
      setLocalPickedPlace(data.place);
    } catch {
      setLocalPickError("网络错误，暂时无法识别位置。");
    } finally {
      setLocalPickLoading(false);
    }
  }

  const resolveCoordinate = controlledResolve ?? localResolveCoordinate;
  const pickedGcjPoint = pickedPlace ? toCoordSystem(pickedPlace, "gcj02") : null;

  return (
    <div className="flex flex-col gap-5">
      {!hideMap && (
        <TripMap
          places={places}
          routes={routes}
          config={mapConfig}
          selectedPlaceId={selectedId}
          onSelectPlace={setSelectedId}
          pickMode={canEdit && pickOnMap}
          pickedPoint={pickedGcjPoint}
          onPickLocation={(lng, lat) => {
            void resolveCoordinate(lng, lat, "gcj02");
          }}
        />
      )}

      {canEdit && (
        <div className="tc-card flex flex-col gap-3.5 rounded-2xl p-4">
          <h3 className="font-serif text-base font-semibold">添加地点</h3>

          <PlaceSearchBox tripId={tripId} defaultCity={defaultCity} />

          <LocateButtons
            pickOnMap={pickOnMap}
            onTogglePickOnMap={togglePickOnMap}
            loading={pickLoading}
            onError={setPickError}
            onResolve={resolveCoordinate}
          />

          {pickError && (
            <p className="rounded-xl border border-danger/40 bg-danger/5 px-3 py-2 text-xs text-danger">{pickError}</p>
          )}

          {pickedPlace && <PickedPlaceCard tripId={tripId} pickedPlace={pickedPlace} onClear={clearPicked} />}

          <details className="group text-sm">
            <summary className="cursor-pointer list-none text-xs text-ink-soft select-none hover:text-ink [&::-webkit-details-marker]:hidden">
              搜不到？手动填写名称和坐标
              <span className="ml-1 group-open:hidden">▸</span>
              <span className="ml-1 hidden group-open:inline">▾</span>
            </summary>
            <div className="mt-3">
              <ManualPlaceForm tripId={tripId} />
            </div>
          </details>
        </div>
      )}

      {places.length > 0 ? (
        <ol className="flex flex-col gap-2.5">
          {places.map((place, index) => (
            <PlaceListItem
              key={place.id}
              tripId={tripId}
              place={place}
              index={index}
              total={places.length}
              selected={place.id === selectedId}
              canEdit={canEdit}
              onSelect={() => setSelectedId(place.id)}
            />
          ))}
        </ol>
      ) : (
        <div className="rounded-2xl border border-dashed border-line bg-paper-raised/60 px-5 py-8 text-center text-sm text-ink-soft">
          还没有添加地点。{canEdit && "在上方输入名称搜索，或者用“我的位置”“在地图上点选”。"}
        </div>
      )}
    </div>
  );
}

function LandmarkKindSelector({
  name,
  defaultKind,
}: {
  name: string;
  defaultKind: LandmarkKind;
}) {
  const [selected, setSelected] = useState<LandmarkKind>(defaultKind);
  return (
    <div className="flex flex-col gap-1.5">
      <input type="hidden" name={name} value={LANDMARK_META[selected].label} />
      <span className="text-xs text-ink-soft">地标建筑图标</span>
      <div className="grid grid-cols-4 gap-1.5">
        {LANDMARK_KINDS.map((kind) => {
          const meta = LANDMARK_META[kind];
          const active = selected === kind;
          return (
            <button
              key={kind}
              type="button"
              onClick={() => setSelected(kind)}
              className={`flex flex-col items-center gap-1 rounded-xl border px-1.5 py-2 text-[11px] transition ${
                active
                  ? "border-accent bg-accent/10 font-semibold text-ink"
                  : "border-line bg-paper-raised text-ink-soft hover:border-ink-soft"
              }`}
            >
              <span style={{ color: meta.color }}>
                <LandmarkIcon kind={kind} size={17} />
              </span>
              <span className="truncate">{meta.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Sight / 吃过 / 住过 switch, plus stars and price for meals and stays. */
function PlaceRecordFields({ place }: { place: PlaceSummary }) {
  const [kind, setKind] = useState<PlaceKind>(place.kind);
  const [rating, setRating] = useState(place.rating ?? 0);
  const isRecord = kind !== "sight";

  return (
    <div className="flex flex-col gap-2.5">
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="rating" value={isRecord ? String(rating) : ""} />
      <div className="flex flex-col gap-1.5">
        <span className="text-ink-soft">这是</span>
        <div className="grid grid-cols-3 gap-1.5">
          {PLACE_KINDS.map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setKind(k)}
              aria-pressed={kind === k}
              className={`rounded-xl border px-2 py-2 text-sm transition ${
                kind === k ? "border-accent bg-accent/10 font-semibold text-ink" : "border-line bg-paper-raised text-ink-soft hover:border-ink-soft"
              }`}
            >
              {k === "sight" ? "景点 / 打卡" : k === "eat" ? "吃过" : "住过"}
            </button>
          ))}
        </div>
      </div>

      {isRecord && (
        <div className="tc-rise flex flex-col gap-2.5 rounded-xl border border-line bg-paper-raised p-3">
          <div className="flex flex-col gap-1">
            <span className="text-ink-soft">打几星</span>
            <div className="flex items-center gap-1" role="radiogroup" aria-label="评分">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={rating === n}
                  aria-label={`${n} 星`}
                  onClick={() => setRating(rating === n ? 0 : n)}
                  className={`grid size-10 place-items-center rounded-lg text-2xl leading-none transition ${
                    n <= rating ? "text-[#d98a1c]" : "text-ink-soft/30 hover:text-[#d98a1c]/60"
                  }`}
                >
                  ★
                </button>
              ))}
              {rating > 0 && <span className="ml-1 text-xs text-ink-soft">再点一次取消</span>}
            </div>
          </div>
          <label className="flex flex-col gap-1">
            <span className="text-ink-soft">{kind === "eat" ? "人均" : "每晚价格"}（可选）</span>
            <input
              name="price"
              defaultValue={place.price ?? ""}
              maxLength={40}
              placeholder={kind === "eat" ? "例如：¥80" : "例如：¥680 / 晚"}
              className="rounded-lg border border-line bg-paper px-2.5 py-1.5 text-sm outline-none focus:border-accent"
            />
          </label>
          <p className="text-[11px] text-ink-soft">想配照片：在“相册”里上传，“关联地标”选这家。</p>
        </div>
      )}
    </div>
  );
}

function PlaceListItem({
  tripId,
  place,
  index,
  total,
  selected,
  canEdit,
  onSelect,
}: {
  tripId: string;
  place: PlaceSummary;
  index: number;
  total: number;
  selected: boolean;
  canEdit: boolean;
  onSelect: () => void;
}) {
  const [editState, onEditSubmit, editPending] = useEditFormAction(updatePlace, initialFormState);
  const [deleteState, deleteAction] = useActionState(deletePlace, initialFormState);
  const [, moveAction] = useActionState(movePlace, initialFormState);
  const navLinks = buildNavigationLinks(place);
  const serviceLinks = buildServiceLinks(place);
  const inferredKind = inferLandmarkKind(place.name, place.category);

  return (
    <li
      className={`tc-card rounded-2xl p-3.5 transition ${
        selected ? "ring-2 ring-accent/60" : "hover:border-ink-soft"
      }`}
    >
      <div className="flex flex-col gap-2.5">
        <div className="flex items-start justify-between gap-2">
          <button type="button" onClick={onSelect} className="flex min-w-0 flex-1 items-start gap-3 text-left">
            <PlaceLandmarkBadge
              name={place.name}
              category={place.category}
              index={index}
              lit={selected}
            />
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-1.5">
                <span className="font-serif text-base font-semibold break-words">{place.name}</span>
                {place.kind !== "sight" && <PlaceKindTag kind={place.kind} />}
              </span>
              {(place.rating || place.price) && (
                <span className="mt-0.5 flex items-center gap-2 text-xs">
                  {place.rating ? <Stars value={place.rating} /> : null}
                  {place.price && <span className="text-ink-soft">{place.price}</span>}
                </span>
              )}
              {place.address && (
                <span className="block text-xs text-ink-soft break-words">{place.address}</span>
              )}
            </span>
          </button>

          {canEdit && (
            <div className="flex shrink-0 items-center gap-1">
              <form action={moveAction}>
                <input type="hidden" name="id" value={place.id} />
                <input type="hidden" name="tripId" value={tripId} />
                <input type="hidden" name="direction" value="up" />
                <button
                  type="submit"
                  disabled={index === 0}
                  aria-label="上移"
                  className="flex size-9 items-center justify-center rounded-lg border border-line text-sm text-ink-soft hover:border-ink-soft disabled:opacity-30"
                >
                  ↑
                </button>
              </form>
              <form action={moveAction}>
                <input type="hidden" name="id" value={place.id} />
                <input type="hidden" name="tripId" value={tripId} />
                <input type="hidden" name="direction" value="down" />
                <button
                  type="submit"
                  disabled={index === total - 1}
                  aria-label="下移"
                  className="flex size-9 items-center justify-center rounded-lg border border-line text-sm text-ink-soft hover:border-ink-soft disabled:opacity-30"
                >
                  ↓
                </button>
              </form>
            </div>
          )}
        </div>

        {place.note && <p className="pl-12 text-sm whitespace-pre-wrap text-ink-soft">{place.note}</p>}

        <div className="flex flex-wrap items-center justify-between gap-2 pl-12 text-xs text-ink-soft">
          <span>
            {LANDMARK_META[inferredKind].label} · {regionLabel[place.region]} · {coordSystemLabel[place.coordSystem]}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {navLinks.map((link) => (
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
            {serviceLinks.map((svc) => (
              <a
                key={svc.id}
                href={svc.url}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-full border border-accent/25 bg-accent/6 px-2 py-0.5 font-medium text-accent hover:bg-accent hover:text-accent-ink"
              >
                {svc.label} ↗
              </a>
            ))}
          </div>
        </div>

        {canEdit && (
          <div className="pl-12">
            <details className="text-xs">
              <summary className="inline-flex cursor-pointer list-none items-center rounded-lg border border-line px-3 py-1.5 text-ink-soft select-none hover:border-ink-soft hover:text-ink [&::-webkit-details-marker]:hidden">
                {place.kind === "sight" ? "编辑 / 记成吃过住过 / 删除" : "编辑 / 打分 / 删除"}
              </summary>
              <div className="mt-2.5 flex flex-col gap-3 rounded-xl border border-line bg-paper p-3">
                <FormMessage state={editState} />
                <FormMessage state={deleteState} />
                <form onSubmit={onEditSubmit} className="flex flex-col gap-3">
                  <input type="hidden" name="id" value={place.id} />
                  <input type="hidden" name="tripId" value={tripId} />
                  <label className="flex flex-col gap-1">
                    <span className="text-ink-soft">地点名称</span>
                    <input
                      name="name"
                      defaultValue={place.name}
                      maxLength={120}
                      required
                      className="rounded-lg border border-line bg-paper-raised px-2.5 py-1.5 text-sm outline-none focus:border-accent"
                    />
                  </label>
                  <PlaceRecordFields place={place} />
                  <LandmarkKindSelector name="category" defaultKind={inferredKind} />
                  <label className="flex flex-col gap-1">
                    <span className="text-ink-soft">备注 / 短评（会显示在卡片明信片上）</span>
                    <textarea
                      name="note"
                      defaultValue={place.note ?? ""}
                      maxLength={1000}
                      rows={2}
                      placeholder="例如：招牌菜一定要点；房间能看到海"
                      className="rounded-lg border border-line bg-paper-raised px-2.5 py-1.5 text-sm outline-none focus:border-accent"
                    />
                  </label>
                  <div>
                    <SubmitButton pending={editPending}>保存修改</SubmitButton>
                  </div>
                </form>
                <form action={deleteAction} className="border-t border-line pt-2.5">
                  <input type="hidden" name="id" value={place.id} />
                  <input type="hidden" name="tripId" value={tripId} />
                  <SubmitButton variant="danger">移除此地点</SubmitButton>
                </form>
              </div>
            </details>
          </div>
        )}
      </div>
    </li>
  );
}

function PlaceSearchBox({ tripId, defaultCity }: { tripId: string; defaultCity?: string | null }) {
  const tripCity = searchCityFromDestination(defaultCity);
  const [query, setQuery] = useState("");
  const [useCity, setUseCity] = useState(Boolean(tripCity));
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchInfo, setSearchInfo] = useState<string | null>(null);
  const [results, setResults] = useState<PlaceSearchResult[]>([]);
  const [searchedFor, setSearchedFor] = useState("");
  const city = useCity && tripCity ? tripCity : "";

  // Search as you type (debounced); stale requests are cancelled.
  useEffect(() => {
    const q = query.trim();
    if (q.length < 1) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      setSearchError(null);
      setSearchInfo(null);
      try {
        const params = new URLSearchParams({ q, region: "cn" });
        if (city) params.set("city", city);
        const res = await fetch(`/api/maps/search?${params.toString()}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const data = (await res.json()) as {
          error?: string;
          message?: string;
          configured?: boolean;
          results?: PlaceSearchResult[];
        };
        if (!res.ok) {
          setSearchError(data.error ?? "搜索失败，请稍后再试。");
          setResults([]);
          return;
        }
        if (data.message) setSearchInfo(data.message);
        const list = data.results ?? [];
        setResults(list);
        setSearchedFor(q);
        if (data.configured && list.length === 0) {
          setSearchInfo(city ? `在${city}没找到，试试点“全国”或换个关键词。` : "没找到，换个关键词试试。");
        }
      } catch {
        if (!controller.signal.aborted) {
          setSearchError("网络错误，暂时无法搜索。");
          setResults([]);
        }
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, 450);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, city]);

  const showResults = query.trim().length > 0;

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center gap-2 rounded-xl border border-line bg-paper px-3 focus-within:border-accent">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden className="shrink-0 text-ink-soft">
          <circle cx="11" cy="11" r="6.5" />
          <path d="m16 16 4 4" />
        </svg>
        <input
          type="search"
          enterKeyHint="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="景点、餐厅、酒店…边输入边搜索"
          maxLength={80}
          className="min-w-0 flex-1 bg-transparent py-2.5 text-base outline-none"
        />
        {searching && query.trim() && <span className="shrink-0 text-xs text-ink-soft">搜索中…</span>}
      </div>

      {tripCity && (
        <div className="flex items-center gap-1.5 text-xs">
          <span className="text-ink-soft">搜索范围：</span>
          {(
            [
              [true, tripCity],
              [false, "全国"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={label}
              type="button"
              onClick={() => setUseCity(value)}
              className={`rounded-full border px-2.5 py-1 transition ${
                useCity === value ? "border-accent bg-accent/10 font-semibold text-accent" : "border-line text-ink-soft hover:text-ink"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {showResults && searchError && <p className="text-sm text-danger">{searchError}</p>}
      {showResults && searchInfo && <p className="text-sm text-ink-soft">{searchInfo}</p>}

      {showResults && results.length > 0 && (
        <ul
          className={`flex flex-col divide-y divide-line rounded-xl border border-line bg-paper transition-opacity ${
            searching || searchedFor !== query.trim() ? "opacity-60" : ""
          }`}
        >
          {results.map((r, i) => (
            <SearchResultRow key={r.providerPlaceId ?? `${r.name}-${i}`} tripId={tripId} result={r} />
          ))}
        </ul>
      )}
    </div>
  );
}

/** One search hit with a one-tap add; stays in the list as "已添加" afterwards. */
function SearchResultRow({ tripId, result: r }: { tripId: string; result: PlaceSearchResult }) {
  const [state, action, pending] = useActionState(addPlace, initialFormState);
  const added = Boolean(state.ok);

  return (
    <li className="flex items-center justify-between gap-3 px-3 py-2.5">
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        <PlaceLandmarkBadge name={r.name} category={r.category} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{r.name}</p>
          <p className="truncate text-xs text-ink-soft">
            {[r.address, r.category?.split(";")[0]].filter(Boolean).join(" · ") ||
              `${r.lng.toFixed(5)}, ${r.lat.toFixed(5)}`}
          </p>
          {state.message && !state.ok && <p className="text-xs text-danger">{state.message}</p>}
        </div>
      </div>
      <form action={action} className="shrink-0">
        <input type="hidden" name="tripId" value={tripId} />
        <input type="hidden" name="name" value={r.name} />
        <input type="hidden" name="address" value={r.address ?? ""} />
        <input type="hidden" name="lng" value={String(r.lng)} />
        <input type="hidden" name="lat" value={String(r.lat)} />
        <input type="hidden" name="coordSystem" value={r.coordSystem} />
        <input type="hidden" name="region" value={r.region} />
        <input type="hidden" name="provider" value={r.provider} />
        <input type="hidden" name="providerPlaceId" value={r.providerPlaceId ?? ""} />
        <input type="hidden" name="category" value={r.category ?? ""} />
        <input type="hidden" name="note" value="" />
        <button
          type="submit"
          disabled={pending || added}
          aria-label={added ? `已添加 ${r.name}` : `添加 ${r.name}`}
          className={`flex h-9 min-w-9 items-center justify-center rounded-full px-3 text-sm font-semibold transition ${
            added
              ? "bg-ok/12 text-ok"
              : "bg-accent text-accent-ink hover:opacity-90 disabled:opacity-60"
          }`}
        >
          {added ? "已添加 ✓" : pending ? "…" : "＋"}
        </button>
      </form>
    </li>
  );
}

function PickedPlaceCard({
  tripId,
  pickedPlace,
  onClear,
}: {
  tripId: string;
  pickedPlace: PlaceSearchResult;
  onClear: () => void;
}) {
  const [addState, addAction] = useActionState(addPlace, initialFormState);
  const inferred = inferLandmarkKind(pickedPlace.name, pickedPlace.category);

  return (
    <form
      key={`${pickedPlace.lng}-${pickedPlace.lat}`}
      action={addAction}
      className="tc-rise flex flex-col gap-3 rounded-xl border border-accent/45 bg-paper p-3.5"
    >
      <FormMessage state={addState} />
      <input type="hidden" name="tripId" value={tripId} />
      <input type="hidden" name="address" value={pickedPlace.address ?? ""} />
      <input type="hidden" name="lng" value={String(pickedPlace.lng)} />
      <input type="hidden" name="lat" value={String(pickedPlace.lat)} />
      <input type="hidden" name="coordSystem" value={pickedPlace.coordSystem} />
      <input type="hidden" name="region" value={pickedPlace.region} />
      <input type="hidden" name="provider" value={pickedPlace.provider} />
      <input type="hidden" name="providerPlaceId" value={pickedPlace.providerPlaceId ?? ""} />

      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-ok">已自动识别位置</p>
          <p className="text-xs text-ink-soft">
            {pickedPlace.address ?? `${pickedPlace.lng.toFixed(5)}, ${pickedPlace.lat.toFixed(5)}`}
          </p>
        </div>
        <button type="button" onClick={onClear} className="text-xs text-ink-soft hover:text-ink">
          清除
        </button>
      </div>

      <div className="grid gap-2.5 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-xs">
          <span className="text-ink-soft">地点名称（可修改）</span>
          <input
            name="name"
            defaultValue={pickedPlace.name}
            required
            maxLength={120}
            className="rounded-lg border border-line bg-paper-raised px-2.5 py-1.5 text-sm outline-none focus:border-accent"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs">
          <span className="text-ink-soft">备注（可选）</span>
          <input
            name="note"
            maxLength={1000}
            placeholder="例如：今天打卡的第一站"
            className="rounded-lg border border-line bg-paper-raised px-2.5 py-1.5 text-sm outline-none focus:border-accent"
          />
        </label>
      </div>

      <LandmarkKindSelector name="category" defaultKind={inferred} />

      <div>
        <SubmitButton>点亮并添加到旅行</SubmitButton>
      </div>
    </form>
  );
}

function LocateButtons({
  pickOnMap,
  onTogglePickOnMap,
  loading,
  onError,
  onResolve,
}: {
  pickOnMap: boolean;
  onTogglePickOnMap: () => void;
  loading: boolean;
  onError: (msg: string | null) => void;
  onResolve: (lng: number, lat: number, coordSystem: "wgs84" | "gcj02") => Promise<void>;
}) {
  const [locating, setLocating] = useState(false);

  function handleGpsLocate() {
    onError(null);
    if (typeof window === "undefined" || !("geolocation" in navigator)) {
      onError("当前浏览器不支持定位，请改用“在地图上点选”或搜索。");
      return;
    }
    if (!window.isSecureContext) {
      onError("当前不是 HTTPS 地址，浏览器不允许定位。请改用“在地图上点选”。");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        void onResolve(pos.coords.longitude, pos.coords.latitude, "wgs84");
      },
      (err) => {
        setLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          onError("没有拿到位置权限。请在浏览器设置里允许本站使用位置信息，或改用“在地图上点选”。");
        } else if (err.code === err.TIMEOUT) {
          onError("定位超时，请重试或改用“在地图上点选”。");
        } else {
          onError("暂时无法获取当前位置，请改用“在地图上点选”。");
        }
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 30_000 },
    );
  }

  const btn =
    "flex flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-sm font-medium transition disabled:opacity-50";

  return (
    <div className="flex gap-2">
      <button
        type="button"
        onClick={handleGpsLocate}
        disabled={locating || loading}
        className={`${btn} border-line bg-paper hover:border-accent hover:text-accent`}
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <circle cx="12" cy="12" r="3.5" />
          <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
        </svg>
        {locating ? "定位中…" : loading ? "识别中…" : "我的位置"}
      </button>
      <button
        type="button"
        onClick={() => {
          onTogglePickOnMap();
          if (!pickOnMap) window.scrollTo({ top: 0, behavior: "smooth" });
        }}
        className={`${btn} ${
          pickOnMap ? "border-ok bg-ok/10 text-ok" : "border-line bg-paper hover:border-accent hover:text-accent"
        }`}
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z" />
          <circle cx="12" cy="10" r="2.3" />
        </svg>
        {pickOnMap ? "点选中（再点退出）" : "在地图上点选"}
      </button>
    </div>
  );
}

function ManualPlaceForm({ tripId }: { tripId: string }) {
  const [state, action] = useActionState(addPlace, initialFormState);
  const [region, setRegion] = useState<"cn" | "intl">("cn");

  return (
    <form action={action} className="flex flex-col gap-3">
      <FormMessage state={state} />
      <input type="hidden" name="tripId" value={tripId} />
      <input type="hidden" name="provider" value="manual" />
      <input type="hidden" name="providerPlaceId" value="" />

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">地点名称</span>
          <input
            name="name"
            required
            maxLength={120}
            placeholder="例如：西湖断桥 / 清水寺"
            className="rounded-xl border border-line bg-paper px-3 py-2 text-sm outline-none focus:border-accent"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">地址（可选）</span>
          <input
            name="address"
            maxLength={300}
            placeholder="街道或区域"
            className="rounded-xl border border-line bg-paper px-3 py-2 text-sm outline-none focus:border-accent"
          />
        </label>
      </div>

      <LandmarkKindSelector name="category" defaultKind="star" />

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">地区</span>
          <select
            name="region"
            value={region}
            onChange={(e) => setRegion(e.target.value as "cn" | "intl")}
            className="rounded-xl border border-line bg-paper px-3 py-2 text-sm outline-none focus:border-accent"
          >
            <option value="cn">中国大陆</option>
            <option value="intl">海外</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">坐标系</span>
          <select
            name="coordSystem"
            defaultValue={region === "cn" ? "gcj02" : "wgs84"}
            key={region}
            className="rounded-xl border border-line bg-paper px-3 py-2 text-sm outline-none focus:border-accent"
          >
            <option value="gcj02">GCJ-02（高德 / 腾讯）</option>
            <option value="wgs84">WGS84（GPS / Google / 海外）</option>
          </select>
        </label>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">经度（lng）</span>
          <input
            name="lng"
            type="number"
            step="any"
            required
            placeholder="例如：116.397026"
            className="rounded-xl border border-line bg-paper px-3 py-2 text-sm outline-none focus:border-accent"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">纬度（lat）</span>
          <input
            name="lat"
            type="number"
            step="any"
            required
            placeholder="例如：39.918058"
            className="rounded-xl border border-line bg-paper px-3 py-2 text-sm outline-none focus:border-accent"
          />
        </label>
      </div>

      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">备注（可选）</span>
        <input
          name="note"
          maxLength={1000}
          placeholder="例如：推荐停留 2 小时"
          className="rounded-xl border border-line bg-paper px-3 py-2 text-sm outline-none focus:border-accent"
        />
      </label>

      <div>
        <SubmitButton>点亮并添加到旅行</SubmitButton>
      </div>
    </form>
  );
}
