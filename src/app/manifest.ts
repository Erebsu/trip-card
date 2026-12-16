import type { MetadataRoute } from "next";

/**
 * Web App Manifest so mobile visitors and card owners can add Trip Card to
 * their home screen and open it full-screen like a native travel app.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Trip Card · 旅行卡片",
    short_name: "Trip Card",
    description: "开源的 NFC 旅行明信片与行程地图平台。轻触卡片，重温旅途。",
    start_url: "/",
    display: "standalone",
    background_color: "#f6f1e7",
    theme_color: "#b83a2b",
    lang: "zh-CN",
    icons: [
      {
        src: "/favicon.ico",
        sizes: "any",
        type: "image/x-icon",
      },
    ],
  };
}
