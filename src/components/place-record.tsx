import { placeKindLabel, type PlaceKind } from "@/lib/maps/types";

/** Read-only 1–5 star rating. */
export function Stars({ value, className = "" }: { value: number; className?: string }) {
  const n = Math.max(0, Math.min(5, Math.round(value)));
  return (
    <span className={`tracking-tight text-[#d98a1c] ${className}`} aria-label={`${n} 星`} title={`${n} 星`}>
      {"★".repeat(n)}
      <span className="text-ink-soft/35">{"★".repeat(5 - n)}</span>
    </span>
  );
}

/** Small "吃过" / "住过" pill. */
export function PlaceKindTag({ kind }: { kind: PlaceKind }) {
  const tone =
    kind === "eat"
      ? "border-[#c26a1b]/40 bg-[#fbf1e4] text-[#a3560f]"
      : kind === "stay"
        ? "border-[#2d5f7c]/40 bg-[#e8f1f6] text-[#2d5f7c]"
        : "border-line bg-paper text-ink-soft";
  return (
    <span className={`inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${tone}`}>
      {placeKindLabel[kind]}
    </span>
  );
}
