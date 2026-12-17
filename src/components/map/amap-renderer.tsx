"use client";

import { useEffect, useRef, useState } from "react";
import { toCoordSystem, wgs84ToGcj02 } from "@/lib/maps/coords";
import {
  AMAP_THEMES,
  inferLandmarkKind,
  LANDMARK_META,
  landmarkIconSvgString,
  type AmapThemeId,
} from "@/lib/maps/landmarks";
import { buildNavigationLinks, type PlaceSummary, type TripRouteSummary } from "@/lib/maps/types";
import { TravelLandmarkStamp } from "../postcard-art";
import { loadAmap, type AMapMapInstance, type AMapMarkerInstance, type AMapNamespace } from "./amap-loader";
import { PlaceLandmarkBadge } from "./landmark-icon";

function buildPickPinElement(): HTMLDivElement {
  const el = document.createElement("div");
  el.style.position = "relative";
  el.style.width = "22px";
  el.style.height = "22px";

  const ring = document.createElement("span");
  ring.className = "tc-pin-pulse";
  ring.style.position = "absolute";
  ring.style.inset = "-5px";
  ring.style.borderRadius = "9999px";
  ring.style.background = "rgba(44, 110, 80, 0.35)";

  const dot = document.createElement("span");
  dot.style.position = "relative";
  dot.style.display = "block";
  dot.style.width = "22px";
  dot.style.height = "22px";
  dot.style.borderRadius = "9999px";
  dot.style.background = "#2c6e50";
  dot.style.border = "3px solid #ffffff";
  dot.style.boxShadow = "0 3px 10px rgba(0,0,0,0.35)";

  el.appendChild(ring);
  el.appendChild(dot);
  return el;
}

/** Blue "you are here" dot, styled like the AMap / Apple Maps location puck. */
function buildMyLocationElement(): HTMLDivElement {
  const el = document.createElement("div");
  el.style.position = "relative";
  el.style.width = "18px";
  el.style.height = "18px";

  const halo = document.createElement("span");
  halo.className = "tc-pin-pulse";
  halo.style.position = "absolute";
  halo.style.inset = "-9px";
  halo.style.borderRadius = "9999px";
  halo.style.background = "rgba(37, 118, 235, 0.28)";

  const dot = document.createElement("span");
  dot.style.position = "relative";
  dot.style.display = "block";
  dot.style.width = "18px";
  dot.style.height = "18px";
  dot.style.borderRadius = "9999px";
  dot.style.background = "#2576eb";
  dot.style.border = "3px solid #ffffff";
  dot.style.boxShadow = "0 2px 8px rgba(0,0,0,0.35)";

  el.appendChild(halo);
  el.appendChild(dot);
  return el;
}

/**
 * Builds a prominent, two-tone illustrated architectural landmark stamp pin.
 * When lit ("点亮"), it elevates, glows with a warm pulse halo, and pops its
 * dark editorial label so the landmark stands out unmistakably on the map.
 */
function buildLandmarkMarkerElement(place: PlaceSummary, index: number, lit: boolean): HTMLDivElement {
  const kind = inferLandmarkKind(place.name, place.category);
  const meta = LANDMARK_META[kind];

  const wrapper = document.createElement("div");
  wrapper.title = place.name;
  wrapper.style.display = "flex";
  wrapper.style.flexDirection = "column";
  wrapper.style.alignItems = "center";
  wrapper.style.cursor = "pointer";
  wrapper.style.userSelect = "none";
  wrapper.style.transform = lit ? "translateY(-6px) scale(1.08)" : "scale(1)";
  wrapper.style.transition = "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)";

  const iconBox = document.createElement("div");
  iconBox.style.position = "relative";
  iconBox.style.display = "flex";
  iconBox.style.alignItems = "center";
  iconBox.style.justifyContent = "center";
  iconBox.style.width = lit ? "48px" : "38px";
  iconBox.style.height = lit ? "48px" : "38px";
  iconBox.style.borderRadius = "16px";
  iconBox.style.background = lit
    ? `linear-gradient(145deg, ${meta.color}, #1b2428)`
    : meta.tint;
  iconBox.style.color = lit ? "#ffffff" : meta.color;
  iconBox.style.border = lit ? "3px solid #fffdf9" : `2px solid ${meta.color}`;
  iconBox.style.boxShadow = lit
    ? `0 10px 24px -4px ${meta.color}bb, 0 3px 8px rgba(0,0,0,0.28)`
    : "0 4px 12px rgba(27,36,40,0.2)";

  if (lit) {
    const pulse = document.createElement("span");
    pulse.className = "tc-pin-pulse";
    pulse.style.position = "absolute";
    pulse.style.inset = "-7px";
    pulse.style.borderRadius = "20px";
    pulse.style.background = `${meta.color}66`;
    pulse.style.pointerEvents = "none";
    iconBox.appendChild(pulse);
  }

  const svgWrap = document.createElement("span");
  svgWrap.style.position = "relative";
  svgWrap.style.display = "inline-flex";
  svgWrap.innerHTML = landmarkIconSvgString(kind, lit ? 24 : 19);
  iconBox.appendChild(svgWrap);

  const badge = document.createElement("span");
  badge.textContent = String(index + 1);
  badge.style.position = "absolute";
  badge.style.top = "-7px";
  badge.style.right = "-7px";
  badge.style.minWidth = "19px";
  badge.style.height = "19px";
  badge.style.padding = "0 4px";
  badge.style.borderRadius = "9999px";
  badge.style.display = "inline-flex";
  badge.style.alignItems = "center";
  badge.style.justifyContent = "center";
  badge.style.fontSize = "10px";
  badge.style.fontWeight = "800";
  badge.style.border = "2px solid #fffdf9";
  badge.style.background = lit ? "#b83a2b" : meta.color;
  badge.style.color = "#ffffff";
  iconBox.appendChild(badge);

  const tip = document.createElement("div");
  tip.style.width = "10px";
  tip.style.height = "10px";
  tip.style.marginTop = "-5px";
  tip.style.transform = "rotate(45deg)";
  tip.style.background = lit ? "#1b2428" : meta.tint;
  tip.style.borderRight = lit ? "none" : `2px solid ${meta.color}`;
  tip.style.borderBottom = lit ? "none" : `2px solid ${meta.color}`;

  const pill = document.createElement("div");
  pill.textContent = place.name.length > 10 ? `${place.name.slice(0, 10)}…` : place.name;
  pill.style.marginTop = "4px";
  pill.style.padding = "3px 10px";
  pill.style.borderRadius = "9999px";
  pill.style.fontSize = "11px";
  pill.style.fontWeight = lit ? "700" : "600";
  pill.style.whiteSpace = "nowrap";
  pill.style.background = lit ? "#1b2428" : "rgba(255,253,249,0.96)";
  pill.style.color = lit ? "#ffffff" : "#1b2428";
  pill.style.border = lit ? "1.5px solid rgba(255,255,255,0.28)" : `1px solid ${meta.color}55`;
  pill.style.boxShadow = "0 3px 10px rgba(0,0,0,0.16)";

  wrapper.appendChild(iconBox);
  wrapper.appendChild(tip);
  wrapper.appendChild(pill);
  return wrapper;
}

export function AmapRenderer({
  amapJsKey,
  places,
  routes = [],
  selectedPlaceId,
  onSelectPlace,
  pickMode = false,
  pickedPoint = null,
  onPickLocation,
  showFloatingCard = true,
  showStampStrip = true,
  heightClass = "h-80 sm:h-96",
}: {
  amapJsKey: string;
  places: PlaceSummary[];
  routes?: TripRouteSummary[];
  selectedPlaceId?: string | null;
  onSelectPlace?: (placeId: string | null) => void;
  pickMode?: boolean;
  pickedPoint?: { lng: number; lat: number } | null;
  onPickLocation?: (lng: number, lat: number) => void;
  showFloatingCard?: boolean;
  showStampStrip?: boolean;
  heightClass?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<AMapMapInstance | null>(null);
  const amapRef = useRef<AMapNamespace | null>(null);
  const markersRef = useRef<Array<{ id: string; marker: AMapMarkerInstance; pos: [number, number] }>>([]);
  const polylinesRef = useRef<unknown[]>([]);
  const pickMarkerRef = useRef<AMapMarkerInstance | null>(null);
  const onSelectRef = useRef(onSelectPlace);
  const onPickRef = useRef(onPickLocation);
  const selectedIdRef = useRef(selectedPlaceId);
  const initialPlacesRef = useRef(places);
  const lastPannedIdRef = useRef<string | null | undefined>(selectedPlaceId);

  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [themeId, setThemeId] = useState<AmapThemeId>("whitesmoke");
  const [playing, setPlaying] = useState(false);
  // The visitor's own position: stays in this browser, never sent anywhere.
  const myLocMarkerRef = useRef<AMapMarkerInstance | null>(null);
  const [locating, setLocating] = useState(false);
  const [locateMsg, setLocateMsg] = useState<string | null>(null);

  useEffect(() => {
    onSelectRef.current = onSelectPlace;
  }, [onSelectPlace]);

  useEffect(() => {
    onPickRef.current = onPickLocation;
  }, [onPickLocation]);

  useEffect(() => {
    selectedIdRef.current = selectedPlaceId;
  }, [selectedPlaceId]);

  useEffect(() => {
    initialPlacesRef.current = places;
  }, [places]);

  // Initialize AMap instance once per key, centered immediately on the first place if present.
  useEffect(() => {
    let cancelled = false;

    loadAmap(amapJsKey)
      .then((AMap) => {
        if (cancelled || !containerRef.current) return;
        amapRef.current = AMap;
        const seed = initialPlacesRef.current[0];
        const initialGcj = seed ? toCoordSystem(seed, "gcj02") : null;
        mapRef.current = new AMap.Map(containerRef.current, {
          zoom: initialGcj ? 14 : 4,
          center: initialGcj ? [initialGcj.lng, initialGcj.lat] : [105.0, 35.0],
          viewMode: "2D",
          mapStyle: "amap://styles/whitesmoke",
        });
        setStatus("ready");
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setStatus("error");
        setErrorMsg(err instanceof Error ? err.message : "高德地图加载失败");
      });

    return () => {
      cancelled = true;
      markersRef.current = [];
      polylinesRef.current = [];
      pickMarkerRef.current = null;
      myLocMarkerRef.current = null;
      mapRef.current?.destroy();
      mapRef.current = null;
    };
  }, [amapJsKey]);

  // Apply chosen map style dynamically.
  useEffect(() => {
    const map = mapRef.current;
    if (status !== "ready" || !map) return;
    const theme = AMAP_THEMES.find((t) => t.id === themeId);
    if (theme) {
      map.setMapStyle?.(theme.styleUrl);
    }
  }, [status, themeId]);

  // Sync landmark markers whenever places change.
  useEffect(() => {
    const map = mapRef.current;
    const AMap = amapRef.current;
    if (status !== "ready" || !map || !AMap) return;

    if (markersRef.current.length > 0) {
      map.remove(markersRef.current.map((m) => m.marker));
      markersRef.current = [];
    }

    if (places.length === 0) {
      map.setZoomAndCenter(4, [105.0, 35.0], true);
      return;
    }

    const created = places.map((place, index) => {
      const gcj = toCoordSystem(place, "gcj02");
      const pos: [number, number] = [gcj.lng, gcj.lat];
      const isSelected = place.id === selectedIdRef.current;
      const marker = new AMap.Marker({
        position: pos,
        title: place.name,
        content: buildLandmarkMarkerElement(place, index, isSelected),
        anchor: "bottom-center",
        zIndex: isSelected ? 130 : 100,
      });
      marker.on("click", () => {
        setPlaying(false);
        onSelectRef.current?.(place.id);
      });
      return { id: place.id, marker, pos };
    });

    map.add(created.map((c) => c.marker));
    markersRef.current = created;
    lastPannedIdRef.current = selectedIdRef.current;

    if (created.length === 1) {
      map.setZoomAndCenter(15, created[0].pos, true);
    } else {
      map.setFitView(
        created.map((c) => c.marker),
        true,
        [56, 48, 86, 48],
        15,
      );
    }
  }, [status, places]);

  // Light up selected landmark & pan ONLY when selection actually changes after mount/fit.
  useEffect(() => {
    const map = mapRef.current;
    if (status !== "ready" || !map) return;

    const shouldPan = selectedPlaceId !== lastPannedIdRef.current;
    lastPannedIdRef.current = selectedPlaceId;

    places.forEach((place, index) => {
      const entry = markersRef.current.find((m) => m.id === place.id);
      if (!entry) return;
      const isSelected = place.id === selectedPlaceId;
      entry.marker.setContent?.(buildLandmarkMarkerElement(place, index, isSelected));
      entry.marker.setzIndex?.(isSelected ? 130 : 100);
      if (isSelected && shouldPan) {
        map.panTo(entry.pos);
      }
    });
  }, [status, places, selectedPlaceId]);

  // Draw real route polylines returned by the routing provider.
  useEffect(() => {
    const map = mapRef.current;
    const AMap = amapRef.current;
    if (status !== "ready" || !map || !AMap) return;

    if (polylinesRef.current.length > 0) {
      map.remove(polylinesRef.current);
      polylinesRef.current = [];
    }

    const lines: unknown[] = [];
    for (const route of routes) {
      if (route.polyline.length < 2) continue;
      const gcjPath: Array<[number, number]> = route.polyline.map(([lng, lat]) => {
        const g = toCoordSystem({ lng, lat, coordSystem: route.coordSystem }, "gcj02");
        return [g.lng, g.lat];
      });
      const style = route.mode === "walking" ? "dashed" : "solid";
      const color = route.mode === "transit" ? "#2c6e50" : "#b83a2b";
      lines.push(
        new AMap.Polyline({
          path: gcjPath,
          strokeColor: color,
          strokeWeight: 4.5,
          strokeOpacity: 0.88,
          strokeStyle: style,
          lineJoin: "round",
          showDir: true,
          zIndex: 50,
        }),
      );
    }

    if (lines.length > 0) {
      map.add(lines);
      polylinesRef.current = lines;
    }
  }, [status, routes]);

  // Footprint replay animation: works for 1 place (spotlight zoom) or 2+ places (tour).
  useEffect(() => {
    if (!playing || places.length === 0) return;
    if (places.length === 1) {
      const entry = markersRef.current[0];
      if (entry && mapRef.current) {
        onSelectRef.current?.(places[0].id);
        mapRef.current.setZoomAndCenter(16, entry.pos, false);
      }
      const done = window.setTimeout(() => setPlaying(false), 1600);
      return () => window.clearTimeout(done);
    }

    let step = Math.max(
      0,
      places.findIndex((p) => p.id === selectedIdRef.current),
    );
    if (step >= places.length - 1) step = 0;

    onSelectRef.current?.(places[step].id);
    const id = window.setInterval(() => {
      step += 1;
      if (step >= places.length) {
        setPlaying(false);
        window.clearInterval(id);
        return;
      }
      onSelectRef.current?.(places[step].id);
    }, 1800);

    return () => window.clearInterval(id);
  }, [playing, places]);

  // Click-to-pick mode for dropping a new point directly on the map.
  useEffect(() => {
    const map = mapRef.current;
    if (status !== "ready" || !map) return;

    map.setDefaultCursor?.(pickMode ? "crosshair" : "grab");
    if (!pickMode) return;

    const handler = (ev: { lnglat?: { getLng: () => number; getLat: () => number } }) => {
      if (!ev.lnglat) return;
      onPickRef.current?.(ev.lnglat.getLng(), ev.lnglat.getLat());
    };
    map.on("click", handler);
    return () => {
      map.off("click", handler);
      map.setDefaultCursor?.("grab");
    };
  }, [status, pickMode]);

  // Render temporary preview pin for GPS / map-picked coordinate.
  useEffect(() => {
    const map = mapRef.current;
    const AMap = amapRef.current;
    if (status !== "ready" || !map || !AMap) return;

    if (pickMarkerRef.current) {
      map.remove(pickMarkerRef.current);
      pickMarkerRef.current = null;
    }
    if (!pickedPoint) return;

    const marker = new AMap.Marker({
      position: [pickedPoint.lng, pickedPoint.lat],
      content: buildPickPinElement(),
      anchor: "center",
      zIndex: 145,
    });
    map.add(marker);
    pickMarkerRef.current = marker;
    map.setZoomAndCenter(15, [pickedPoint.lng, pickedPoint.lat], false);
  }, [status, pickedPoint]);

  const selectedIndex = places.findIndex((p) => p.id === selectedPlaceId);
  const selectedPlace = selectedIndex >= 0 ? places[selectedIndex] : null;
  const selectedNavLinks = selectedPlace ? buildNavigationLinks(selectedPlace) : [];

  function handleLocateMe() {
    setLocateMsg(null);
    if (!("geolocation" in navigator) || !window.isSecureContext) {
      setLocateMsg("这个浏览器不支持定位");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const map = mapRef.current;
        const AMap = amapRef.current;
        if (!map || !AMap) return;
        setPlaying(false);
        const g = wgs84ToGcj02({ lng: pos.coords.longitude, lat: pos.coords.latitude });
        const at: [number, number] = [g.lng, g.lat];
        if (myLocMarkerRef.current) map.remove(myLocMarkerRef.current);
        const marker = new AMap.Marker({
          position: at,
          title: "我的位置",
          content: buildMyLocationElement(),
          anchor: "center",
          zIndex: 150,
        });
        map.add(marker);
        myLocMarkerRef.current = marker;
        map.setZoomAndCenter(16, at, false);
      },
      (err) => {
        setLocating(false);
        setLocateMsg(
          err.code === err.PERMISSION_DENIED
            ? "没有位置权限：请在浏览器设置里允许本站使用位置"
            : "暂时定位不到，稍后再试",
        );
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 30_000 },
    );
  }

  function handleFitAll() {
    const map = mapRef.current;
    if (!map || markersRef.current.length === 0) return;
    setPlaying(false);
    if (markersRef.current.length === 1) {
      map.setZoomAndCenter(15, markersRef.current[0].pos, false);
    } else {
      map.setFitView(
        markersRef.current.map((m) => m.marker),
        false,
        [56, 48, 86, 48],
        15,
      );
    }
  }

  return (
    <div className="flex flex-col gap-2.5">
      {/* Dedicated front-and-center map toolbar (always visible, never covered) */}
      <div className="tc-card flex flex-wrap items-center justify-between gap-2 rounded-2xl px-3 py-2">
        <div className="flex items-center gap-1.5">
          {places.length > 0 && (
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold transition ${
                playing
                  ? "bg-accent text-accent-ink shadow-xs"
                  : "bg-accent/12 text-accent hover:bg-accent hover:text-accent-ink"
              }`}
            >
              <span aria-hidden>{playing ? "■" : "▶"}</span>
              <span>{playing ? "巡游中" : places.length === 1 ? "点亮聚焦" : "重温足迹"}</span>
            </button>
          )}
          {places.length > 0 && (
            <button
              type="button"
              onClick={handleFitAll}
              className="rounded-full border border-line bg-paper px-2.5 py-1 text-xs font-medium text-ink-soft hover:border-ink-soft hover:text-ink"
            >
              全景
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 rounded-full bg-paper p-0.5 text-[11px]">
          {AMAP_THEMES.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setThemeId(t.id)}
              className={`rounded-full px-2.5 py-1 font-medium transition ${
                themeId === t.id
                  ? "bg-ink text-paper-raised shadow-xs"
                  : "text-ink-soft hover:text-ink"
              }`}
            >
              {t.label.slice(0, 2)}
            </button>
          ))}
        </div>
      </div>

      {/* Map canvas */}
      <div className={`relative w-full overflow-hidden rounded-3xl border border-line bg-paper-raised shadow-md ${heightClass}`}>
        <div ref={containerRef} className="size-full" />

        {status === "ready" && (
          <div className="absolute top-2.5 right-2.5 z-10 flex flex-col items-end gap-1.5">
            <button
              type="button"
              onClick={handleLocateMe}
              disabled={locating}
              aria-label="定位到我的位置"
              title="定位到我的位置"
              className="grid size-10 place-items-center rounded-xl border border-line bg-paper-raised/95 text-ink shadow-md backdrop-blur-md transition hover:text-[#2576eb] disabled:opacity-60"
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden
                className={locating ? "animate-spin" : undefined}
              >
                <circle cx="12" cy="12" r="7" />
                <circle cx="12" cy="12" r="2.5" fill="currentColor" />
                <path d="M12 1.5v3M12 19.5v3M1.5 12h3M19.5 12h3" />
              </svg>
            </button>
            {locateMsg && (
              <p className="max-w-52 rounded-lg bg-ink/85 px-2.5 py-1.5 text-[11px] leading-snug text-paper-raised shadow-md">
                {locateMsg}
              </p>
            )}
          </div>
        )}

        {/* Compact bottom floating bar when a landmark is selected */}
        {status === "ready" && showFloatingCard && selectedPlace && !pickMode && (
          <div className="tc-rise absolute inset-x-2.5 bottom-2.5 z-10 rounded-2xl border border-line/90 bg-paper-raised/95 px-3 py-2 shadow-lg backdrop-blur-md">
            <div className="flex items-center gap-2.5">
              <PlaceLandmarkBadge
                name={selectedPlace.name}
                category={selectedPlace.category}
                index={selectedIndex}
                lit
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate font-serif text-sm font-semibold text-ink">
                    {selectedPlace.name}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setPlaying(false);
                      onSelectPlace?.(null);
                    }}
                    aria-label="收起浮卡"
                    className="shrink-0 rounded-full px-1.5 text-xs text-ink-soft hover:bg-paper hover:text-ink"
                  >
                    ✕
                  </button>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                  {selectedNavLinks.map((link) => (
                    <a
                      key={link.id}
                      href={link.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-full border border-accent/30 bg-accent/8 px-2 py-0.5 font-medium text-accent transition hover:bg-accent hover:text-accent-ink"
                    >
                      {link.label.replace("地图", "")} →
                    </a>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {status === "loading" && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-paper-raised/90 text-sm text-ink-soft">
            <span className="tc-led inline-block size-2.5 rounded-full bg-accent" />
            <span>正在展开旅行地图…</span>
          </div>
        )}
        {status === "error" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-paper-raised p-4 text-center text-sm text-ink-soft">
            <p className="font-medium text-ink">暂时无法加载高德地图</p>
            <p>{errorMsg}</p>
          </div>
        )}
      </div>

      {/* Collectible travel landmark stamp passport strip right below the map */}
      {showStampStrip && places.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pb-1 pt-0.5">
          {places.map((place, index) => (
            <TravelLandmarkStamp
              key={place.id}
              name={place.name}
              category={place.category}
              index={index}
              lit={place.id === selectedPlaceId}
              onClick={() => {
                setPlaying(false);
                onSelectPlace?.(place.id);
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
