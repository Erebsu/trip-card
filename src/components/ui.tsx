import type { ReactNode } from "react";

const tones = {
  neutral: "border-line bg-paper text-ink-soft",
  accent: "border-accent/35 bg-accent/8 text-accent",
  ok: "border-ok/35 bg-ok/8 text-ok",
  danger: "border-danger/35 bg-danger/8 text-danger",
} as const;

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: keyof typeof tones }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${tones[tone]}`}>
      {children}
    </span>
  );
}

export function Section({
  title,
  description,
  children,
  tone,
  id,
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
  tone?: "danger";
  id?: string;
}) {
  return (
    <section id={id} className="grid scroll-mt-32 gap-4 border-t border-line pt-6 sm:grid-cols-[12rem_1fr]">
      <div className="flex flex-col gap-1">
        <h2 className={`font-serif text-lg font-semibold ${tone === "danger" ? "text-danger" : ""}`}>{title}</h2>
        {description && <p className="text-sm text-ink-soft">{description}</p>}
      </div>
      <div className="flex max-w-2xl flex-col gap-4">{children}</div>
    </section>
  );
}

export function Notice({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "danger" | "ok" }) {
  const cls = {
    neutral: "border-line bg-paper-raised text-ink-soft",
    danger: "border-danger/40 bg-danger/5 text-danger",
    ok: "border-ok/40 bg-ok/5 text-ok",
  }[tone];
  return <div className={`rounded-xl border px-4 py-3 text-sm ${cls}`}>{children}</div>;
}
