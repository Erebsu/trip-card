"use client";

import { useId, useState, type ReactNode } from "react";
import { inferLandmarkKind, LANDMARK_META } from "@/lib/maps/landmarks";
import { LandmarkIcon } from "./map/landmark-icon";

export type PostcardThemeId = "imperial" | "emerald" | "coastal" | "nordic" | "midnight" | "ink";

type PostcardTheme = {
  id: PostcardThemeId;
  label: string;
  gradient: string;
  accentDot: string;
  sunColor: string;
  backLayer: string;
  frontLayer: string;
};

export const POSTCARD_THEMES: PostcardTheme[] = [
  {
    id: "imperial",
    label: "红墙古都",
    gradient: "linear-gradient(135deg, #8e2c22 0%, #b8422f 52%, #dfa06b 100%)",
    accentDot: "#b8422f",
    sunColor: "#ffe4b5",
    backLayer: "rgba(255, 224, 184, 0.2)",
    frontLayer: "rgba(56, 16, 13, 0.34)",
  },
  {
    id: "emerald",
    label: "青绿山水",
    gradient: "linear-gradient(135deg, #17463a 0%, #2b6e59 55%, #84b89c 100%)",
    accentDot: "#2b6e59",
    sunColor: "#f3f7d4",
    backLayer: "rgba(220, 245, 232, 0.22)",
    frontLayer: "rgba(13, 42, 34, 0.34)",
  },
  {
    id: "coastal",
    label: "落日海风",
    gradient: "linear-gradient(135deg, #1f4d70 0%, #447b96 48%, #e29578 100%)",
    accentDot: "#3a7390",
    sunColor: "#ffdfba",
    backLayer: "rgba(255, 230, 210, 0.22)",
    frontLayer: "rgba(18, 41, 61, 0.34)",
  },
  {
    id: "nordic",
    label: "北国雪境",
    gradient: "linear-gradient(135deg, #253b56 0%, #426487 52%, #9eb8cf 100%)",
    accentDot: "#426487",
    sunColor: "#eef6ff",
    backLayer: "rgba(235, 246, 255, 0.25)",
    frontLayer: "rgba(21, 35, 53, 0.36)",
  },
  {
    id: "midnight",
    label: "夜游霓虹",
    gradient: "linear-gradient(135deg, #181f33 0%, #2c3556 54%, #6a4c7a 100%)",
    accentDot: "#3a3f6b",
    sunColor: "#ffe29a",
    backLayer: "rgba(255, 226, 154, 0.16)",
    frontLayer: "rgba(10, 14, 24, 0.42)",
  },
  {
    // Matches the black physical Trip Card; the red sun echoes its LED.
    id: "ink",
    label: "墨黑卡片",
    gradient: "linear-gradient(160deg, #0c0d0f 0%, #17191d 55%, #2a221e 100%)",
    accentDot: "#111214",
    sunColor: "#ff6a55",
    backLayer: "rgba(255, 255, 255, 0.05)",
    frontLayer: "rgba(0, 0, 0, 0.55)",
  },
];

/** Infers a scenic postcard mood from destination & trip title. */
export function inferPostcardTheme(destination?: string | null, title?: string | null): PostcardThemeId {
  const text = `${destination ?? ""} ${title ?? ""}`;
  if (/长春|哈尔滨|吉林|沈阳|东北|黑龙江|北海道|雪|冰|长白山|阿勒泰|北欧|冰岛|滑雪/i.test(text)) {
    return "nordic";
  }
  if (/北京|西安|南京|洛阳|开封|京都|故宫|长城|古都|皇城|平遥|大同|红墙/i.test(text)) {
    return "imperial";
  }
  if (/海|岛|三亚|厦门|青岛|大连|舟山|冲绳|镰仓|济州|威海|日照|海岸|沙滩/i.test(text)) {
    return "coastal";
  }
  if (/上海|深圳|香港|东京|重庆|广州|纽约|夜景|霓虹|都市|摩天/i.test(text)) {
    return "midnight";
  }
  return "emerald";
}

function ScenicBackdropSvg({ theme }: { theme: PostcardTheme }) {
  return (
    <svg
      viewBox="0 0 640 240"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden
      className="pointer-events-none absolute inset-0 size-full"
    >
      {/* Glowing sun / moon disc */}
      <circle cx="530" cy="64" r="34" fill={theme.sunColor} opacity="0.28" />
      <circle cx="530" cy="64" r="20" fill={theme.sunColor} opacity="0.62" />

      {/* Subtle distant clouds / stars */}
      {theme.id === "midnight" || theme.id === "ink" ? (
        <g fill="#fff6d6" opacity="0.55">
          <circle cx="90" cy="46" r="1.8" />
          <circle cx="170" cy="34" r="1.4" />
          <circle cx="265" cy="54" r="2" />
          <circle cx="380" cy="38" r="1.5" />
          <circle cx="445" cy="62" r="1.7" />
        </g>
      ) : (
        <g fill="#ffffff" opacity="0.16">
          <rect x="76" y="46" width="84" height="10" rx="5" />
          <rect x="240" y="34" width="62" height="8" rx="4" />
          <rect x="410" y="54" width="72" height="9" rx="4.5" />
        </g>
      )}

      {/* Back scenic ridge */}
      <path
        d="M0 190 Q110 112 220 158 T440 132 T640 165 L640 240 L0 240 Z"
        fill={theme.backLayer}
      />

      {/* Theme-specific iconic silhouette */}
      {theme.id === "imperial" && (
        <g fill={theme.frontLayer}>
          {/* Classic swept-eave pavilion skyline */}
          <path d="M0 205 Q150 175 310 198 T640 192 L640 240 L0 240 Z" />
          <path d="M430 164 Q478 156 516 130 Q554 156 602 164 L592 172 L440 172 Z" />
          <rect x="458" y="172" width="116" height="28" />
          <path d="M446 148 Q478 143 516 122 Q554 143 586 148 L576 154 L456 154 Z" />
        </g>
      )}

      {theme.id === "nordic" && (
        <g fill={theme.frontLayer}>
          {/* Snowy alpine peaks + pine tree silhouettes */}
          <path d="M0 204 L95 138 L175 186 L280 120 L385 186 L490 132 L640 196 L640 240 L0 240 Z" />
          <path d="M452 195 L466 156 L480 195 Z M490 198 L506 148 L522 198 Z M534 196 L546 164 L558 196 Z" />
        </g>
      )}

      {theme.id === "emerald" && (
        <g fill={theme.frontLayer}>
          {/* Karst mountain layers & calm lake reflection */}
          <path d="M0 198 Q75 110 150 180 Q230 96 315 178 Q410 116 495 176 Q570 138 640 184 L640 240 L0 240 Z" />
          <path d="M90 218 Q180 210 270 218 T450 218 T610 216" stroke="rgba(255,255,255,0.22)" strokeWidth="2" fill="none" />
        </g>
      )}

      {theme.id === "coastal" && (
        <g fill={theme.frontLayer}>
          {/* Coastal headland, lighthouse & rolling sea waves */}
          <path d="M0 196 Q170 176 340 196 T640 188 L640 240 L0 240 Z" />
          <path d="M490 188 L502 126 L516 126 L528 188 Z" />
          <circle cx="509" cy="122" r="6" fill={theme.sunColor} opacity="0.85" />
          <path d="M40 214 Q120 204 200 214 T360 214 T520 214" stroke="rgba(255,255,255,0.26)" strokeWidth="2.5" fill="none" />
        </g>
      )}

      {theme.id === "ink" && (
        <g>
          {/* Layered ink-wash ridges with a thin warm horizon line */}
          <path d="M0 200 Q90 150 180 176 T360 160 T520 172 T640 158 L640 240 L0 240 Z" fill="rgba(255,255,255,0.06)" />
          <path d="M0 214 Q120 190 250 206 T470 198 T640 204 L640 240 L0 240 Z" fill={theme.frontLayer} />
          <path
            d="M0 200 Q90 150 180 176 T360 160 T520 172 T640 158"
            fill="none"
            stroke="#ff6a55"
            strokeOpacity="0.55"
            strokeWidth="1.4"
          />
        </g>
      )}

      {theme.id === "midnight" && (
        <g fill={theme.frontLayer}>
          {/* City skyline + observation tower */}
          <rect x="34" y="156" width="28" height="84" rx="2" />
          <rect x="72" y="138" width="34" height="102" rx="2" />
          <rect x="400" y="152" width="32" height="88" rx="2" />
          <rect x="444" y="132" width="36" height="108" rx="2" />
          <path d="M518 76 L522 76 L530 240 L510 240 Z" />
          <circle cx="520" cy="116" r="11" />
          <circle cx="520" cy="148" r="14" />
          <rect x="556" y="146" width="44" height="94" rx="2" />
        </g>
      )}
    </svg>
  );
}

/** "2027-04-01" -> { year: "2027", day: "04·01" } for the postmark. */
function postmarkParts(date?: string | null): { year: string; day: string } | null {
  const m = date?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? { year: m[1], day: `${m[2]}·${m[3]}` } : null;
}

/** Perforated postage stamp in the theme's colours. */
function PostageStamp({ theme, label }: { theme: PostcardTheme; label: string }) {
  return (
    <div aria-hidden className="tc-stamp pointer-events-none absolute right-4 top-4 z-[4] rotate-[4deg] sm:right-7 sm:top-6">
      <div
        className="relative flex h-20 w-[60px] flex-col items-center justify-between overflow-hidden py-1.5 text-white sm:h-[90px] sm:w-[70px]"
        style={{ background: theme.gradient }}
      >
        <span className="text-[7px] font-bold tracking-[0.2em] opacity-90">TRIP CARD</span>
        <svg viewBox="0 0 40 30" className="w-9 sm:w-10">
          <circle cx="28" cy="9" r="5" fill={theme.sunColor} opacity="0.9" />
          <path d="M0 30 L11 13 L19 22 L26 15 L40 30 Z" fill={theme.frontLayer} />
          <path d="M0 30 L11 13 L19 22 L26 15 L40 30" fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="1" />
        </svg>
        <span className="max-w-full truncate px-1 font-serif text-[10px] font-semibold">{label}</span>
      </div>
    </div>
  );
}

/** Round cancellation mark with wavy lines, stamped over the stamp. */
function Postmark({ date }: { date?: string | null }) {
  // useId() contains characters like ":" or "«»"; keep the SVG href plain.
  const id = `pm-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const parts = postmarkParts(date);
  return (
    <svg
      aria-hidden
      viewBox="0 0 200 120"
      className="pointer-events-none absolute right-12 top-14 z-[5] w-[150px] -rotate-[10deg] text-white/80 sm:right-16 sm:top-[4.6rem] sm:w-[180px]"
      fill="none"
      stroke="currentColor"
    >
      <defs>
        <path id={id} d="M140,60 m-40,0 a40,40 0 1,1 80,0 a40,40 0 1,1 -80,0" />
      </defs>
      {[38, 50, 62, 74, 86].map((y) => (
        <path key={y} d={`M4 ${y} q10 -6 20 0 t20 0 t20 0 t20 0`} strokeWidth="1.6" opacity="0.75" />
      ))}
      <circle cx="140" cy="60" r="52" strokeWidth="2.4" />
      <circle cx="140" cy="60" r="29" strokeWidth="1.4" />
      <text fill="currentColor" stroke="none" fontSize="10.5" fontWeight="700" letterSpacing="2.6">
        <textPath href={`#${id}`}>TRIP CARD · AIR MAIL · POSTCARD ·</textPath>
      </text>
      <text x="140" y="58" textAnchor="middle" fill="currentColor" stroke="none" fontSize="13" fontWeight="800" letterSpacing="1">
        {parts?.year ?? "TAP"}
      </text>
      <text x="140" y="73" textAnchor="middle" fill="currentColor" stroke="none" fontSize="10" fontWeight="600" letterSpacing="1">
        {parts?.day ?? "NFC"}
      </text>
    </svg>
  );
}

/**
 * Illustrated (or photo) postcard front plus a ruled "back" with the message.
 * The full-size version reads like a travel poster: title at the bottom, a
 * perforated stamp and a postmark in the corner.
 */
export function PostcardHero({
  title,
  destination,
  dates,
  summary,
  coverUrl,
  initialTheme,
  eyebrow = "NFC POSTCARD",
  badges,
  footer,
  compact = false,
  showThemeSwitch = true,
  postmarkDate,
}: {
  title: string;
  destination?: string | null;
  dates?: string | null;
  summary?: string | null;
  coverUrl?: string | null;
  initialTheme?: PostcardThemeId;
  eyebrow?: string;
  badges?: ReactNode;
  footer?: ReactNode;
  compact?: boolean;
  /** Visitors don't need to recolour someone else's postcard. */
  showThemeSwitch?: boolean;
  /** Raw "YYYY-MM-DD" start date printed in the postmark. */
  postmarkDate?: string | null;
}) {
  const [themeId, setThemeId] = useState<PostcardThemeId>(
    initialTheme ?? inferPostcardTheme(destination, title),
  );
  const theme = POSTCARD_THEMES.find((t) => t.id === themeId) ?? POSTCARD_THEMES[0];
  const stampLabel = (destination?.split(/[·、,，\s]+/).filter(Boolean).pop() ?? theme.label).slice(0, 4);

  return (
    <header className="tc-card tc-rise relative overflow-hidden rounded-[1.75rem]">
      {/* Front of the postcard: illustration or uploaded cover photo */}
      <div
        className={`relative flex flex-col overflow-hidden text-white ${
          compact ? "px-5 pb-6 pt-5 sm:px-7" : "min-h-[20rem] px-5 pb-7 pt-5 sm:min-h-[24rem] sm:px-9 sm:pb-9 sm:pt-7"
        }`}
        style={{ background: theme.gradient }}
      >
        {coverUrl ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={coverUrl}
              alt=""
              referrerPolicy="no-referrer"
              className="pointer-events-none absolute inset-0 size-full object-cover"
            />
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-black/25"
            />
          </>
        ) : (
          <>
            <ScenicBackdropSvg theme={theme} />
            <div aria-hidden className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-transparent" />
          </>
        )}

        {compact ? (
          <div
            aria-hidden
            className="pointer-events-none absolute right-5 top-5 hidden size-20 -rotate-12 flex-col items-center justify-center rounded-full border-2 border-dashed border-white/45 text-[9px] font-bold tracking-[0.16em] text-white/75 sm:flex"
          >
            <span>AIR MAIL</span>
            <span className="my-0.5 h-px w-10 bg-white/45" />
            <span>TRIP CARD</span>
          </div>
        ) : (
          <>
            <PostageStamp theme={theme} label={stampLabel} />
            <Postmark date={postmarkDate} />
          </>
        )}

        <div className={`relative z-10 flex flex-col gap-3 ${compact ? "" : "flex-1"}`}>
          <div className={`flex flex-wrap items-center gap-2 ${compact ? "justify-between" : "pr-28 sm:pr-48"}`}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-black/25 px-2.5 py-0.5 text-[11px] font-semibold tracking-[0.16em] text-white backdrop-blur-sm">
                <span aria-hidden className="tc-led inline-block size-1.5 rounded-full bg-[#ff7966]" />
                {eyebrow}
              </span>
              {destination && (
                <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-medium text-white backdrop-blur-sm">
                  {destination}
                </span>
              )}
            </div>

            {showThemeSwitch && !coverUrl && (
              <div
                className={`flex items-center gap-1.5 rounded-full bg-black/25 px-2 py-1 backdrop-blur-sm ${compact ? "sm:mr-24" : ""}`}
                title="切换明信片封面色"
              >
                {POSTCARD_THEMES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setThemeId(t.id)}
                    aria-label={`封面主题：${t.label}`}
                    title={t.label}
                    className={`size-3.5 rounded-full border transition ${
                      t.id === themeId ? "scale-125 border-white ring-2 ring-white/40" : "border-white/50 opacity-75 hover:opacity-100"
                    }`}
                    style={{ backgroundColor: t.accentDot }}
                  />
                ))}
              </div>
            )}
          </div>

          {!compact && <div className="min-h-16 flex-1" />}

          <div className={`flex flex-col ${compact ? "gap-1.5 pt-1 sm:pr-24" : "gap-2"}`}>
            {dates && (
              <p
                className={
                  compact
                    ? "order-2 text-xs font-medium text-white/85 sm:text-sm"
                    : "text-xs font-semibold tracking-[0.14em] text-white/85 drop-shadow-sm sm:text-sm"
                }
              >
                {dates}
              </p>
            )}
            <h1
              className={`font-serif font-semibold tracking-tight text-white break-words ${
                compact
                  ? "text-2xl leading-tight drop-shadow-xs sm:text-3xl"
                  : "text-[2.15rem] leading-[1.12] drop-shadow-md sm:text-[3.4rem]"
              }`}
            >
              {title}
            </h1>
          </div>

          {badges && <div className="flex flex-wrap items-center gap-2 pt-1">{badges}</div>}
        </div>
      </div>

      {/* Back of the postcard: ruled paper with the message and the sender */}
      {(summary || footer) && (
        <div className="relative bg-paper-raised">
          <span aria-hidden className="absolute -left-2.5 -top-2.5 size-5 rounded-full border border-line bg-paper" />
          <span aria-hidden className="absolute -right-2.5 -top-2.5 size-5 rounded-full border border-line bg-paper" />
          <div className={`flex flex-col gap-5 ${compact ? "px-6 py-5 sm:px-8" : "px-6 pb-6 pt-7 sm:px-10 sm:pb-8 sm:pt-8"}`}>
            {summary && (
              <p
                className={`whitespace-pre-wrap text-ink/90 ${
                  compact ? "text-sm leading-relaxed sm:text-base" : "tc-ruled font-serif text-[15px] sm:text-[17px]"
                }`}
              >
                {summary}
              </p>
            )}
            {footer}
          </div>
        </div>
      )}
    </header>
  );
}

/** Compact illustrated scenic strip used on the /trips postcard grid. */
export function MiniPostcardBanner({
  destination,
  title,
  style,
}: {
  destination?: string | null;
  title: string;
  /** Owner-chosen theme; null/undefined = inferred from destination. */
  style?: string | null;
}) {
  const themeId = (POSTCARD_THEMES.some((t) => t.id === style) ? style : inferPostcardTheme(destination, title)) as PostcardThemeId;
  const theme = POSTCARD_THEMES.find((t) => t.id === themeId) ?? POSTCARD_THEMES[0];
  return (
    <div
      className="relative h-24 w-full overflow-hidden px-4 py-3 text-white"
      style={{ background: theme.gradient }}
    >
      <ScenicBackdropSvg theme={theme} />
      <div className="relative z-10 flex items-center justify-between gap-2">
        <span className="truncate rounded-full bg-black/25 px-2.5 py-0.5 text-[11px] font-medium backdrop-blur-sm">
          {destination || theme.label}
        </span>
        <span className="rounded-full border border-dashed border-white/45 px-2 py-0.5 font-mono text-[9px] tracking-widest text-white/85">
          POSTCARD
        </span>
      </div>
    </div>
  );
}

/**
 * Collectible vintage travel stamp button for each lit landmark.
 * Tapping a stamp immediately highlights & centers that landmark on the map.
 */
export function TravelLandmarkStamp({
  name,
  category,
  index,
  lit,
  onClick,
}: {
  name: string;
  category?: string | null;
  index: number;
  lit: boolean;
  onClick: () => void;
}) {
  const kind = inferLandmarkKind(name, category);
  const meta = LANDMARK_META[kind];

  return (
    <button
      type="button"
      onClick={onClick}
      className={`group relative flex shrink-0 items-center gap-2.5 rounded-2xl border-2 px-3 py-2 text-left transition-all ${
        lit
          ? "-translate-y-0.5 shadow-md"
          : "border-dashed bg-paper-raised/90 hover:-translate-y-0.5 hover:border-solid"
      }`}
      style={{
        borderColor: lit ? meta.color : `${meta.color}55`,
        backgroundColor: lit ? meta.tint : undefined,
      }}
    >
      <span
        className="relative inline-flex size-9 shrink-0 items-center justify-center rounded-xl transition-transform group-hover:scale-105"
        style={{
          backgroundColor: lit ? meta.color : meta.tint,
          color: lit ? "#ffffff" : meta.color,
          boxShadow: lit ? `0 4px 12px -2px ${meta.color}88` : undefined,
        }}
      >
        <LandmarkIcon kind={kind} size={20} />
        <span
          className="absolute -right-1 -top-1 inline-flex size-4 items-center justify-center rounded-full border border-white text-[9px] font-bold text-white"
          style={{ backgroundColor: lit ? "#1b2428" : meta.color }}
        >
          {index + 1}
        </span>
      </span>
      <span className="flex max-w-[8.5rem] flex-col">
        <span className="truncate font-serif text-xs font-semibold text-ink">{name}</span>
        <span className="text-[10px] font-medium" style={{ color: meta.color }}>
          {lit ? "● 已点亮" : meta.label}
        </span>
      </span>
    </button>
  );
}
