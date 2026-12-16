"use client";

import { useState } from "react";
import { toCoordSystem, type MapRegion } from "@/lib/maps/coords";
import { defaultMapRegionForPlaces } from "@/lib/maps/places";
import type { PlaceSummary, TripRouteSummary } from "@/lib/maps/types";
import { AmapRenderer } from "./amap-renderer";
import { PlaceLandmarkBadge } from "./landmark-icon";

export type MapPublicConfig = {
  amapJsKey: string | null;
  mapStyleUrl: string | null;
};

/**
 * Region-aware map adapter component.
 * - `cn`: AMap JS API 2.0 (GCJ-02, custom themes, landmark icons, playback)
 * - `intl`: WGS84 adapter (ready for MapLibre style URL once configured)
 */
export function TripMap({
  places,
  routes = [],
  config,
  selectedPlaceId,
  onSelectPlace,
  pickMode = false,
  pickedPoint = null,
  onPickLocation,
  showFloatingCard = true,
  showStampStrip = true,
  heightClass,
}: {
  places: PlaceSummary[];
  routes?: TripRouteSummary[];
  config: MapPublicConfig;
  selectedPlaceId?: string | null;
  onSelectPlace?: (placeId: string | null) => void;
  pickMode?: boolean;
  pickedPoint?: { lng: number; lat: number } | null;
  onPickLocation?: (lng: number, lat: number) => void;
  showFloatingCard?: boolean;
  showStampStrip?: boolean;
  heightClass?: string;
}) {
  const defaultRegion = defaultMapRegionForPlaces(places);
  const [regionOverride, setRegionOverride] = useState<MapRegion | null>(null);
  const activeRegion = regionOverride ?? defaultRegion;

  const hasMixedRegions =
    places.some((p) => p.region === "cn") && places.some((p) => p.region === "intl");

  return (
    <div className="flex flex-col gap-2">
      {hasMixedRegions && (
        <div className="flex items-center justify-between text-xs text-ink-soft">
          <span>{activeRegion === "cn" ? "国内视图 · GCJ-02" : "海外视图 · WGS84"}</span>
          <div className="inline-flex rounded-full border border-line bg-paper-raised p-0.5">
            <button
              type="button"
              onClick={() => setRegionOverride("cn")}
              className={`rounded-full px-2.5 py-0.5 transition ${
                activeRegion === "cn" ? "bg-accent text-accent-ink font-medium" : "hover:text-ink"
              }`}
            >
              国内
            </button>
            <button
              type="button"
              onClick={() => setRegionOverride("intl")}
              className={`rounded-full px-2.5 py-0.5 transition ${
                activeRegion === "intl" ? "bg-accent text-accent-ink font-medium" : "hover:text-ink"
              }`}
            >
              海外
            </button>
          </div>
        </div>
      )}

      {activeRegion === "cn" ? (
        config.amapJsKey ? (
          <AmapRenderer
            amapJsKey={config.amapJsKey}
            places={places}
            routes={routes}
            selectedPlaceId={selectedPlaceId}
            onSelectPlace={onSelectPlace}
            pickMode={pickMode}
            pickedPoint={pickedPoint}
            onPickLocation={onPickLocation}
            showFloatingCard={showFloatingCard}
            showStampStrip={showStampStrip}
            heightClass={heightClass}
          />
        ) : (
          <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-line bg-paper-raised px-4 py-12 text-center text-sm text-ink-soft">
            <p className="font-medium text-ink">尚未配置高德地图 Key</p>
            <p>
              在 <code className="rounded bg-paper px-1.5 py-0.5 text-xs">.env.local</code> 中填入{" "}
              <code className="rounded bg-paper px-1.5 py-0.5 text-xs">NEXT_PUBLIC_AMAP_JS_KEY</code> 和{" "}
              <code className="rounded bg-paper px-1.5 py-0.5 text-xs">AMAP_JS_SECURITY_CODE</code> 并重启后即可显示地图。
            </p>
          </div>
        )
      ) : (
        <IntlMapFallback
          places={places}
          mapStyleUrl={config.mapStyleUrl}
          onSelectPlace={onSelectPlace}
          selectedPlaceId={selectedPlaceId}
        />
      )}
    </div>
  );
}

function IntlMapFallback({
  places,
  mapStyleUrl,
  selectedPlaceId,
  onSelectPlace,
}: {
  places: PlaceSummary[];
  mapStyleUrl: string | null;
  selectedPlaceId?: string | null;
  onSelectPlace?: (placeId: string | null) => void;
}) {
  return (
    <div className="tc-card flex flex-col gap-3 rounded-2xl p-4 text-sm">
      <div className="flex flex-col gap-1">
        <p className="font-serif font-semibold text-ink">
          {mapStyleUrl ? "海外矢量地图（WGS84）" : "海外足迹坐标视图（WGS84）"}
        </p>
        <p className="text-xs text-ink-soft">
          {mapStyleUrl
            ? "坐标已统一转换为 WGS84。点选下方地标可快速跳转手机地图导航。"
            : "尚未配置海外矢量瓦片地址（NEXT_PUBLIC_MAP_STYLE_URL）。你仍可查看所有海外地标，并一键跳转 Google / Apple 地图导航。"}
        </p>
      </div>
      {places.length > 0 && (
        <ul className="grid gap-2 sm:grid-cols-2">
          {places.map((p, idx) => {
            const wgs = toCoordSystem(p, "wgs84");
            const selected = p.id === selectedPlaceId;
            return (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => onSelectPlace?.(p.id)}
                  className={`flex w-full items-center gap-2.5 rounded-xl border p-2 text-left text-xs transition ${
                    selected
                      ? "border-accent bg-accent/6 text-ink"
                      : "border-line bg-paper hover:border-ink-soft"
                  }`}
                >
                  <PlaceLandmarkBadge name={p.name} category={p.category} index={idx} lit={selected} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{p.name}</span>
                    <span className="block font-mono text-[11px] text-ink-soft">
                      {wgs.lat.toFixed(4)}, {wgs.lng.toFixed(4)}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
