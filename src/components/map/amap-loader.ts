"use client";

export type AMapMapInstance = {
  add: (overlays: unknown | unknown[]) => void;
  remove: (overlays: unknown | unknown[]) => void;
  setFitView: (
    overlays?: unknown[],
    immediately?: boolean,
    avoid?: [number, number, number, number],
    maxZoom?: number,
  ) => void;
  setZoomAndCenter: (zoom: number, center: [number, number], immediately?: boolean) => void;
  panTo: (position: [number, number]) => void;
  setMapStyle?: (style: string) => void;
  on: (event: string, handler: (ev: { lnglat?: { getLng: () => number; getLat: () => number } }) => void) => void;
  off: (event: string, handler: (ev: { lnglat?: { getLng: () => number; getLat: () => number } }) => void) => void;
  setDefaultCursor?: (cursor: string) => void;
  destroy: () => void;
};

export type AMapMarkerInstance = {
  on: (event: string, handler: () => void) => void;
  setContent?: (content: string | HTMLElement) => void;
  setzIndex?: (z: number) => void;
};

export type AMapNamespace = {
  Map: new (
    container: HTMLElement,
    options: {
      zoom?: number;
      center?: [number, number];
      viewMode?: "2D" | "3D";
      mapStyle?: string;
    },
  ) => AMapMapInstance;
  Marker: new (options: {
    position: [number, number];
    title?: string;
    content?: string | HTMLElement;
    offset?: unknown;
    anchor?: string;
    zIndex?: number;
  }) => AMapMarkerInstance;
  Polyline: new (options: {
    path: Array<[number, number]>;
    strokeColor?: string;
    strokeWeight?: number;
    strokeOpacity?: number;
    strokeStyle?: "solid" | "dashed";
    lineJoin?: "round" | "miter" | "bevel";
    showDir?: boolean;
    zIndex?: number;
  }) => unknown;
  Pixel: new (x: number, y: number) => unknown;
};

declare global {
  interface Window {
    _AMapSecurityConfig?: {
      serviceHost?: string;
    };
    AMap?: AMapNamespace;
  }
}

let loadingPromise: Promise<AMapNamespace> | null = null;
let loadedKey: string | null = null;

/**
 * Loads AMap JS API 2.0 in the browser using our server-side security proxy
 * (`/api/amap/service`), so `AMAP_JS_SECURITY_CODE` never reaches the browser.
 */
export function loadAmap(amapJsKey: string): Promise<AMapNamespace> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("AMap can only be loaded in the browser."));
  }
  if (window.AMap && loadedKey === amapJsKey) {
    return Promise.resolve(window.AMap);
  }
  if (loadingPromise && loadedKey === amapJsKey) {
    return loadingPromise;
  }

  loadedKey = amapJsKey;
  window._AMapSecurityConfig = {
    serviceHost: `${window.location.origin}/api/amap/service`,
  };

  loadingPromise = new Promise<AMapNamespace>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-amap-sdk="2.0"]');
    if (existing && window.AMap) {
      resolve(window.AMap);
      return;
    }

    const script = document.createElement("script");
    script.src = `https://webapi.amap.com/maps?v=2.0&key=${encodeURIComponent(amapJsKey)}`;
    script.async = true;
    script.dataset.amapSdk = "2.0";

    const timer = window.setTimeout(() => {
      loadingPromise = null;
      reject(new Error("高德地图脚本加载超时"));
    }, 15_000);

    script.onload = () => {
      window.clearTimeout(timer);
      if (window.AMap) {
        resolve(window.AMap);
      } else {
        loadingPromise = null;
        reject(new Error("高德地图脚本已加载，但未初始化"));
      }
    };

    script.onerror = () => {
      window.clearTimeout(timer);
      loadingPromise = null;
      script.remove();
      reject(new Error("高德地图脚本加载失败，请检查网络或 Key 配置"));
    };

    document.head.appendChild(script);
  });

  return loadingPromise;
}
