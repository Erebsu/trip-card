"use client";

import { useState, type ReactNode } from "react";
import { TripItineraryPanel } from "@/components/itinerary/trip-itinerary-panel";
import { TripMap, type MapPublicConfig } from "@/components/map/trip-map";
import { TripPlacesPanel } from "@/components/map/trip-places-panel";
import { toCoordSystem } from "@/lib/maps/coords";
import type {
  PlaceSearchResult,
  PlaceSummary,
  TripDaySummary,
  TripRouteSummary,
} from "@/lib/maps/types";

type TabId = "places" | "itinerary" | "media" | "settings";

/**
 * Split-screen travel workbench for /trips/[id]:
 * - Desktop left column: sticky tall interactive map with themes, landmark icons,
 *   real route polylines, footprint replay, and click-to-pick mode.
 * - Desktop right column: tabbed workspace for Places, Daily Itinerary, and Settings.
 */
export function TripWorkbench({
  tripId,
  destination,
  startDate,
  places,
  days,
  routes,
  cardCount,
  mediaCount,
  canEdit,
  mapConfig,
  mediaSlot,
  settingsSlot,
}: {
  tripId: string;
  destination: string | null;
  startDate: string | null;
  places: PlaceSummary[];
  days: TripDaySummary[];
  routes: TripRouteSummary[];
  cardCount: number;
  mediaCount: number;
  canEdit: boolean;
  mapConfig: MapPublicConfig;
  mediaSlot: ReactNode;
  settingsSlot: ReactNode;
}) {
  const [activeTab, setActiveTab] = useState<TabId>("places");
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(places[0]?.id ?? null);
  const [pickOnMap, setPickOnMap] = useState(false);
  const [pickedPlace, setPickedPlace] = useState<PlaceSearchResult | null>(null);
  const [pickLoading, setPickLoading] = useState(false);
  const [pickError, setPickError] = useState<string | null>(null);

  async function resolveCoordinate(lng: number, lat: number, coordSystem: "wgs84" | "gcj02") {
    setPickLoading(true);
    setPickError(null);
    try {
      const params = new URLSearchParams({ lng: String(lng), lat: String(lat), coordSystem });
      const res = await fetch(`/api/maps/regeo?${params.toString()}`, { cache: "no-store" });
      const data = (await res.json()) as { error?: string; place?: PlaceSearchResult };
      if (!res.ok || !data.place) {
        setPickError(data.error ?? "暂时无法识别该位置。");
        return;
      }
      setPickedPlace(data.place);
      setActiveTab("places");
    } catch {
      setPickError("网络错误，暂时无法识别位置。");
    } finally {
      setPickLoading(false);
    }
  }

  const pickedGcjPoint = pickedPlace ? toCoordSystem(pickedPlace, "gcj02") : null;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(23rem,0.9fr)] lg:items-start">
      {/* Left column: sticky interactive map */}
      <div className="flex flex-col gap-2.5 lg:sticky lg:top-20">
        <TripMap
          places={places}
          routes={routes}
          config={mapConfig}
          selectedPlaceId={selectedPlaceId}
          onSelectPlace={setSelectedPlaceId}
          pickMode={canEdit && pickOnMap}
          pickedPoint={pickedGcjPoint}
          onPickLocation={(lng, lat) => {
            void resolveCoordinate(lng, lat, "gcj02");
          }}
          heightClass="h-[340px] sm:h-[420px] lg:h-[calc(100vh-11rem)] lg:min-h-[520px]"
        />
        {canEdit && pickOnMap && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-ok/40 bg-ok/8 px-3.5 py-2 text-xs text-ok">
            <span>地图点选模式已开启：在地图上点击任意建筑即可识别并添加到右侧。</span>
            <button
              type="button"
              onClick={() => setPickOnMap(false)}
              className="shrink-0 font-semibold underline"
            >
              退出点选
            </button>
          </div>
        )}
      </div>

      {/* Right column: tabbed workspace */}
      <div className="flex min-w-0 flex-col gap-5">
        <div
          role="tablist"
          aria-label="旅行工作台分区"
          className="grid grid-cols-4 rounded-2xl border border-line bg-paper-raised p-1 text-xs shadow-xs"
        >
          {(
            [
              ["places", `地标 (${places.length})`],
              ["itinerary", `行程 (${days.length})`],
              ["media", `相册手记 (${mediaCount})`],
              ["settings", `分享设置 (${cardCount})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={activeTab === id}
              onClick={() => setActiveTab(id)}
              className={`rounded-xl px-2 py-2 font-semibold transition ${
                activeTab === id
                  ? "bg-accent text-accent-ink shadow-xs"
                  : "text-ink-soft hover:text-ink"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {activeTab === "places" && (
          <TripPlacesPanel
            tripId={tripId}
            defaultCity={destination}
            places={places}
            routes={routes}
            canEdit={canEdit}
            mapConfig={mapConfig}
            hideMap
            selectedPlaceId={selectedPlaceId}
            onSelectPlace={setSelectedPlaceId}
            pickOnMap={pickOnMap}
            onTogglePickOnMap={() => setPickOnMap((v) => !v)}
            pickedPlace={pickedPlace}
            pickLoading={pickLoading}
            pickError={pickError}
            onPickError={setPickError}
            onClearPicked={() => setPickedPlace(null)}
            onResolveCoordinate={resolveCoordinate}
          />
        )}

        {activeTab === "itinerary" && (
          <TripItineraryPanel
            tripId={tripId}
            startDate={startDate}
            days={days}
            places={places}
            routes={routes}
            canEdit={canEdit}
          />
        )}

        {activeTab === "media" && mediaSlot}

        {activeTab === "settings" && <div className="flex flex-col gap-6">{settingsSlot}</div>}
      </div>
    </div>
  );
}
