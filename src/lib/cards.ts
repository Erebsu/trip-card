import { z } from "zod";

export const CARD_STATUSES = ["unclaimed", "active", "lost", "revoked"] as const;
export type CardStatus = (typeof CARD_STATUSES)[number];
export type CardVisibility = "public" | "private";

export const cardStatusLabel: Record<CardStatus, string> = {
  unclaimed: "待认领",
  active: "正常",
  lost: "已挂失",
  revoked: "已停用",
};

/**
 * Card tokens are 43-char base64url strings (app_private.new_token()).
 * Anything else can't be a card, so we skip the database round trip.
 */
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;
export function isCardTokenFormat(token: unknown): token is string {
  return typeof token === "string" && TOKEN_RE.test(token);
}

export function cardUrl(siteUrl: string, token: string): string {
  return `${siteUrl.replace(/\/+$/, "")}/c/${token}`;
}

/**
 * True when the site URL can't be opened from a phone that taps the card:
 * localhost / loopback, or a non-https address other than a private LAN IP.
 */
export function siteUrlWarning(siteUrl: string): "localhost" | "lan" | null {
  let host: string;
  try {
    host = new URL(siteUrl).hostname;
  } catch {
    return "localhost";
  }
  if (host === "localhost" || host === "::1" || host === "[::1]" || host.startsWith("127.")) {
    return "localhost";
  }
  if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host) || host.endsWith(".local")) {
    return "lan";
  }
  return null;
}

export const cardNameSchema = z
  .string()
  .trim()
  .max(60, "卡片名称最多 60 字")
  .transform((v) => (v === "" ? null : v));

/** What a stranger sees after tapping the card. Mirrors public.get_card_page. */
export type VisitorView =
  | "lost"
  | "revoked"
  | "private"
  | "no_trip"
  | "trip_private"
  | "ok";

export function visitorView(card: {
  status: CardStatus;
  visibility: CardVisibility;
  trip: { status: string; visibility: string } | null;
  tripBindable: boolean;
}): VisitorView {
  if (card.status === "lost" || card.status === "revoked") return card.status;
  if (card.visibility === "private") return "private";
  if (!card.trip || card.trip.status === "trashed" || !card.tripBindable) return "no_trip";
  if (card.trip.visibility === "private") return "trip_private";
  return "ok";
}

export const visitorViewText: Record<VisitorView, string> = {
  lost: "访客会看到：此卡已挂失。",
  revoked: "访客会看到：此卡已停用。",
  private: "访客会看到：卡片主人没有公开这张卡。",
  no_trip: "访客会看到：这张卡暂时没有展示旅行。",
  trip_private: "访客会看到：这段旅行是私密的。把旅行的可见范围改成“仅限链接”或“公开”，别人碰卡才能看到内容。",
  ok: "访客会看到绑定旅行的主页。",
};
