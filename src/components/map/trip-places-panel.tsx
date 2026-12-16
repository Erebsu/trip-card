"use client";

import { useActionState, useState, type FormEvent } from "react";
import { addPlace, deletePlace, movePlace, updatePlace } from "@/app/trips/place-actions";
import { FormMessage, SubmitButton, useEditFormAction } from "@/components/form";
import { initialFormState } from "@/lib/form-state";
import { toCoordSystem } from "@/lib/maps/coords";
import { inferLandmarkKind, LANDMARK_KINDS, LANDMARK_META, type LandmarkKind } from "@/lib/maps/landmarks";
import { coordSystemLabel, regionLabel } from "@/lib/maps/places";
import {
  buildNavigationLinks,
  buildServiceLinks,
  type PlaceSearchResult,
  type PlaceSummary,
  type TripRouteSummary,
} from "@/lib/maps/types";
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
  const [addMode, setAddMode] = useState<"search" | "locate" | "manual">("search");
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
      setAddMode("locate");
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
        <div className="tc-card flex flex-col gap-4 rounded-2xl p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-serif text-base font-semibold">添加新地标</h3>
            <div className="inline-flex rounded-full border border-line bg-paper p-0.5 text-xs">
              <button
                type="button"
                onClick={() => {
                  setAddMode("search");
                  if (pickOnMap) togglePickOnMap();
                }}
                className={`rounded-full px-3 py-1 transition ${
                  addMode === "search" ? "bg-accent text-accent-ink font-semibold" : "text-ink-soft hover:text-ink"
                }`}
              >
                搜索地点
              </button>
              <button
                type="button"
                onClick={() => setAddMode("locate")}
                className={`rounded-full px-3 py-1 transition ${
                  addMode === "locate" ? "bg-accent text-accent-ink font-semibold" : "text-ink-soft hover:text-ink"
                }`}
              >
                定位 / 点图
              </button>
              <button
                type="button"
                onClick={() => {
                  setAddMode("manual");
                  if (pickOnMap) togglePickOnMap();
                }}
                className={`rounded-full px-3 py-1 transition ${
                  addMode === "manual" ? "bg-accent text-accent-ink font-semibold" : "text-ink-soft hover:text-ink"
                }`}
              >
                手动坐标
              </button>
            </div>
          </div>

          {addMode === "search" && <PlaceSearchBox tripId={tripId} defaultCity={defaultCity} />}
          {addMode === "locate" && (
            <AutoLocateBox
              tripId={tripId}
              pickOnMap={pickOnMap}
              onTogglePickOnMap={togglePickOnMap}
              pickedPlace={pickedPlace}
              loading={pickLoading}
              error={pickError}
              onError={setPickError}
              onClearPicked={clearPicked}
              onResolve={resolveCoordinate}
            />
          )}
          {addMode === "manual" && <ManualPlaceForm tripId={tripId} />}
        </div>
      )}

      {/* Picked location quick-add banner even when user is on Search tab */}
      {canEdit && addMode !== "locate" && pickedPlace && (
        <PickedPlaceCard
          tripId={tripId}
          pickedPlace={pickedPlace}
          onClear={clearPicked}
        />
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
          还没有点亮任何地标。{canEdit && "在上方搜索、自动定位或点击左侧地图即可添加。"}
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
              <span className="block font-serif text-base font-semibold break-words">{place.name}</span>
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
                  className="rounded-lg border border-line px-1.5 py-0.5 text-xs text-ink-soft hover:border-ink-soft disabled:opacity-30"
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
                  className="rounded-lg border border-line px-1.5 py-0.5 text-xs text-ink-soft hover:border-ink-soft disabled:opacity-30"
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
              <summary className="cursor-pointer text-ink-soft select-none hover:text-ink">
                切换地标图标 / 编辑备注 / 移除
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
                  <LandmarkKindSelector name="category" defaultKind={inferredKind} />
                  <label className="flex flex-col gap-1">
                    <span className="text-ink-soft">备注（会显示在卡片明信片上）</span>
                    <textarea
                      name="note"
                      defaultValue={place.note ?? ""}
                      maxLength={1000}
                      rows={2}
                      placeholder="例如：提前一周预约门票、傍晚看日落最佳"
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
  const [query, setQuery] = useState("");
  const [city, setCity] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchInfo, setSearchInfo] = useState<string | null>(null);
  const [results, setResults] = useState<PlaceSearchResult[]>([]);
  const [addState, addAction] = useActionState(addPlace, initialFormState);

  async function onSearch(e: FormEvent) {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;

    setSearching(true);
    setSearchError(null);
    setSearchInfo(null);

    try {
      const params = new URLSearchParams({ q, region: "cn" });
      if (city.trim()) params.set("city", city.trim());
      const res = await fetch(`/api/maps/search?${params.toString()}`, { cache: "no-store" });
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
      if (data.configured && list.length === 0) {
        setSearchInfo("没有找到相关地点，试试换个关键词或填上城市名。");
      }
    } catch {
      setSearchError("网络错误，暂时无法搜索。");
      setResults([]);
    } finally {
      setSearching(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <FormMessage state={addState} />
      <form onSubmit={onSearch} className="flex flex-col gap-2 sm:flex-row">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="搜索景点、餐厅、地标…（高德）"
          maxLength={80}
          className="min-w-0 flex-1 rounded-xl border border-line bg-paper px-3 py-2 text-sm outline-none focus:border-accent"
        />
        <input
          type="text"
          value={city}
          onChange={(e) => setCity(e.target.value)}
          placeholder={defaultCity ? `城市（如 ${defaultCity.slice(0, 10)}）` : "城市（可选）"}
          maxLength={40}
          className="w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm outline-none focus:border-accent sm:w-32"
        />
        <button
          type="submit"
          disabled={searching || !query.trim()}
          className="rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-accent-ink transition hover:opacity-90 disabled:opacity-50"
        >
          {searching ? "搜索中…" : "搜索"}
        </button>
      </form>

      {searchError && <p className="text-sm text-danger">{searchError}</p>}
      {searchInfo && <p className="text-sm text-ink-soft">{searchInfo}</p>}

      {results.length > 0 && (
        <ul className="flex flex-col divide-y divide-line rounded-xl border border-line bg-paper">
          {results.map((r, i) => (
            <li key={r.providerPlaceId ?? `${r.name}-${i}`} className="flex items-center justify-between gap-3 px-3 py-2.5">
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <PlaceLandmarkBadge name={r.name} category={r.category} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{r.name}</p>
                  <p className="truncate text-xs text-ink-soft">
                    {[r.address, r.category].filter(Boolean).join(" · ") || `${r.lng.toFixed(5)}, ${r.lat.toFixed(5)}`}
                  </p>
                </div>
              </div>
              <form action={addAction} className="shrink-0">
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
                <SubmitButton variant="quiet">点亮</SubmitButton>
              </form>
            </li>
          ))}
        </ul>
      )}
    </div>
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

function AutoLocateBox({
  tripId,
  pickOnMap,
  onTogglePickOnMap,
  pickedPlace,
  loading,
  error,
  onError,
  onClearPicked,
  onResolve,
}: {
  tripId: string;
  pickOnMap: boolean;
  onTogglePickOnMap: () => void;
  pickedPlace: PlaceSearchResult | null;
  loading: boolean;
  error: string | null;
  onError: (msg: string | null) => void;
  onClearPicked: () => void;
  onResolve: (lng: number, lat: number, coordSystem: "wgs84" | "gcj02") => Promise<void>;
}) {
  const [locating, setLocating] = useState(false);

  function handleGpsLocate() {
    onError(null);
    if (typeof window === "undefined" || !("geolocation" in navigator)) {
      onError("当前浏览器不支持定位，请使用“点击地图选点”或搜索地点。");
      return;
    }
    if (!window.isSecureContext) {
      onError("浏览器限制：非 HTTPS 局域网地址无法调用 GPS 定位（本机 localhost 或正式上线 HTTPS 后可用）。现在可以直接点右侧“点击地图选点”。");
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
          onError("你拒绝了位置权限，请在浏览器地址栏允许定位，或改用“点击地图选点”。");
        } else if (err.code === err.TIMEOUT) {
          onError("获取定位超时，请重试或改用“点击地图选点”。");
        } else {
          onError("暂时无法获取当前位置，请改用“点击地图选点”。");
        }
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 30_000 },
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={handleGpsLocate}
          disabled={locating || loading}
          className="rounded-xl bg-accent px-3.5 py-2 text-sm font-semibold text-accent-ink transition hover:opacity-90 disabled:opacity-50"
        >
          {locating ? "正在定位…" : loading ? "正在识别地名…" : "获取当前定位"}
        </button>
        <button
          type="button"
          onClick={onTogglePickOnMap}
          className={`rounded-xl border px-3.5 py-2 text-sm font-semibold transition ${
            pickOnMap
              ? "border-ok bg-ok/10 text-ok"
              : "border-line bg-paper text-ink hover:border-ink-soft"
          }`}
        >
          {pickOnMap ? "正在地图点选（点击关闭）" : "点击地图选点"}
        </button>
      </div>
      <p className="text-xs text-ink-soft">
        自动将 GPS 坐标转换并识别周边地标；局域网 HTTP 环境下可直接开启“点击地图选点”，在地图上点击任意建筑落点。
      </p>

      {error && <p className="rounded-xl border border-danger/40 bg-danger/5 px-3 py-2 text-xs text-danger">{error}</p>}

      {pickedPlace && (
        <PickedPlaceCard tripId={tripId} pickedPlace={pickedPlace} onClear={onClearPicked} />
      )}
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
