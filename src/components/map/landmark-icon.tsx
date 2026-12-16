import { inferLandmarkKind, LANDMARK_META, type LandmarkKind } from "@/lib/maps/landmarks";

/** Pure React SVG landmark icon matching the custom AMap marker icons. */
export function LandmarkIcon({
  kind,
  size = 16,
  className = "",
}: {
  kind: LandmarkKind;
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={className}
    >
      {kind === "heritage" && (
        <>
          <path d="M3 9.5C6.5 9 9.5 6.8 12 4c2.5 2.8 5.5 5 9 5.5" />
          <path d="M5 10v2.5h14V10" />
          <path d="M7 12.5V19M12 12.5V19M17 12.5V19" />
          <path d="M4 19h16" />
        </>
      )}
      {kind === "tower" && (
        <>
          <path d="M12 2.5V6" />
          <circle cx="12" cy="8.5" r="2.2" />
          <path d="M10.4 10.6 8.5 20.5M13.6 10.6l1.9 9.9" />
          <path d="M9.3 15.5h5.4M7 20.5h10" />
        </>
      )}
      {kind === "nature" && (
        <>
          <path d="m3.5 16.5 5.2-8.2 3.6 5.2 2.4-3.4 5.8 6.4" />
          <path d="M3.5 19.5c2 1 3.8 1 5.8 0 1.8-.9 3.6-.9 5.4 0 2 1 3.8 1 5.8 0" />
        </>
      )}
      {kind === "food" && (
        <>
          <path d="M8.5 5.5c0 1 .9 1.3.9 2.3M12 4.5c0 1 .9 1.3.9 2.3M15.5 5.5c0 1 .9 1.3.9 2.3" />
          <path d="M4.5 11.5h15a7.5 7.5 0 0 1-15 0Z" />
          <path d="M8.5 19.5h7" />
        </>
      )}
      {kind === "stay" && (
        <>
          <path d="M3.5 11.5 12 4.5l8.5 7" />
          <path d="M6 10.5V19.5h12v-9" />
          <path d="M10 19.5v-5h4v5" />
        </>
      )}
      {kind === "transit" && (
        <>
          <rect x="6" y="4" width="12" height="12.5" rx="3" />
          <path d="M6 11h12" />
          <circle cx="9.2" cy="13.8" r="0.8" fill="currentColor" />
          <circle cx="14.8" cy="13.8" r="0.8" fill="currentColor" />
          <path d="m8.5 16.5-2 3.5M15.5 16.5l2 3.5" />
        </>
      )}
      {kind === "street" && (
        <>
          <path d="M12 3v2.2" />
          <ellipse cx="12" cy="11.5" rx="5.5" ry="6" />
          <path d="M9.5 5.8c-1.5 2.4-1.5 8.8 0 11.4M14.5 5.8c1.5 2.4 1.5 8.8 0 11.4" />
          <path d="M9.5 17.5h5M12 17.5V21" />
        </>
      )}
      {kind === "star" && (
        <path d="m12 3.5 2.4 5.4 5.9.6-4.4 3.9 1.3 5.8L12 16.2 6.8 19.2l1.3-5.8-4.4-3.9 5.9-.6L12 3.5Z" />
      )}
    </svg>
  );
}

/** Circular tinted landmark emblem for place cards and timeline rows. */
export function PlaceLandmarkBadge({
  name,
  category,
  index,
  lit = false,
}: {
  name: string;
  category?: string | null;
  index?: number;
  lit?: boolean;
}) {
  const kind = inferLandmarkKind(name, category);
  const meta = LANDMARK_META[kind];
  return (
    <span
      className="relative inline-flex size-9 shrink-0 items-center justify-center rounded-xl border transition-all"
      style={{
        backgroundColor: lit ? meta.color : meta.tint,
        borderColor: lit ? meta.color : `${meta.color}40`,
        color: lit ? "#ffffff" : meta.color,
        boxShadow: lit ? `0 4px 14px -2px ${meta.color}88` : undefined,
      }}
    >
      <LandmarkIcon kind={kind} size={18} />
      {typeof index === "number" && (
        <span
          className="absolute -right-1.5 -top-1.5 inline-flex size-4 items-center justify-center rounded-full border border-paper-raised text-[10px] font-bold"
          style={{
            backgroundColor: lit ? "#1b2428" : meta.color,
            color: "#ffffff",
          }}
        >
          {index + 1}
        </span>
      )}
    </span>
  );
}
