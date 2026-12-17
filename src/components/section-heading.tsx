import type { ReactNode } from "react";

/** Postcard section heading: small spaced English kicker over a serif title. */
export function SectionHeading({
  kicker,
  title,
  aside,
}: {
  kicker: string;
  title: string;
  aside?: ReactNode;
}) {
  return (
    <div className="flex items-end justify-between gap-3">
      <div className="flex flex-col gap-1">
        <span className="flex items-center gap-2 text-[10.5px] font-semibold tracking-[0.24em] text-accent">
          <span aria-hidden className="h-px w-5 bg-accent/60" />
          {kicker}
        </span>
        <h2 className="font-serif text-[1.4rem] leading-tight font-semibold sm:text-2xl">{title}</h2>
      </div>
      {aside && <div className="shrink-0 pb-0.5 text-xs text-ink-soft">{aside}</div>}
    </div>
  );
}
