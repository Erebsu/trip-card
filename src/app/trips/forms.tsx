"use client";

import { useEffect, useState } from "react";
import { Field, FormMessage, SubmitButton, TextArea, useEditFormAction } from "@/components/form";
import { POSTCARD_THEMES } from "@/components/postcard-art";
import { initialFormState } from "@/lib/form-state";
import {
  SUGGESTED_TRIP_TAGS,
  TRIP_TAG_LEN,
  TRIP_TAG_MAX,
  TRIP_VISIBILITIES,
  visibilityHint,
  visibilityLabel,
  type TripVisibility,
} from "@/lib/trips";
import { createTrip, updateTrip } from "./actions";

export type TripFormValues = {
  id?: string;
  title: string;
  destination: string;
  startDate: string;
  endDate: string;
  summary: string;
  visibility: TripVisibility;
  /** "" = automatic */
  postcardStyle: string;
  tags: string[];
};

const empty: TripFormValues = {
  title: "",
  destination: "",
  startDate: "",
  endDate: "",
  summary: "",
  visibility: "private",
  postcardStyle: "",
  tags: [],
};

const QUICK_DAYS = [
  [2, "周末 2 天"],
  [3, "3 天"],
  [5, "5 天"],
  [7, "7 天"],
] as const;

/** "2027-03-28" + 3 days (inclusive) -> "2027-03-30". */
function endDateFor(start: string, days: number): string {
  const d = new Date(`${start}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days - 1);
  return d.toISOString().slice(0, 10);
}

function todayLocal(): string {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

/** Debounced AMap city suggestions, shown through a native <datalist>. */
function useDestinationSuggestions(query: string) {
  const [suggestions, setSuggestions] = useState<string[]>([]);
  useEffect(() => {
    const q = query.trim();
    if (q.length < 1 || q.length > 40) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/maps/destinations?q=${encodeURIComponent(q)}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const data = (await res.json()) as { suggestions?: string[] };
        setSuggestions((data.suggestions ?? []).filter((s) => s !== q));
      } catch {
        // Aborted or offline: keep whatever we had.
      }
    }, 350);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);
  return suggestions;
}

export function TripForm({
  values = empty,
  canChangeVisibility = true,
}: {
  values?: TripFormValues;
  canChangeVisibility?: boolean;
}) {
  const editing = Boolean(values.id);
  const [state, onSubmit, pending] = useEditFormAction(editing ? updateTrip : createTrip, initialFormState);
  const err = state.fieldErrors ?? {};

  const [destination, setDestination] = useState(values.destination);
  const [startDate, setStartDate] = useState(values.startDate);
  const [endDate, setEndDate] = useState(values.endDate);
  const suggestions = useDestinationSuggestions(destination);

  function quickDays(days: number) {
    const start = startDate || todayLocal();
    setStartDate(start);
    setEndDate(endDateFor(start, days));
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5">
      {values.id && <input type="hidden" name="id" value={values.id} />}
      <FormMessage state={state} />
      <Field label="旅行名称" name="title" defaultValue={values.title} maxLength={120} required errors={err.title} placeholder="例如：京都赏樱" />

      <Field
        label="目的地"
        name="destination"
        value={destination}
        onChange={(e) => setDestination(e.target.value)}
        list="trip-destination-suggestions"
        autoComplete="off"
        maxLength={200}
        errors={err.destination}
        placeholder="例如：杭州、云南 · 大理、日本 · 京都"
        hint="输入时会提示城市名。之后添加地点时，默认在这个城市里搜。"
      />
      <datalist id="trip-destination-suggestions">
        {suggestions.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>

      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-3 sm:gap-4">
          <Field
            label="开始日期"
            name="startDate"
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            errors={err.startDate}
          />
          <Field
            label="结束日期"
            name="endDate"
            type="date"
            value={endDate}
            min={startDate || undefined}
            onChange={(e) => setEndDate(e.target.value)}
            errors={err.endDate}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-ink-soft">玩几天：</span>
          {QUICK_DAYS.map(([days, label]) => {
            const active = Boolean(startDate) && endDate === endDateFor(startDate, days);
            return (
              <button
                key={days}
                type="button"
                onClick={() => quickDays(days)}
                className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                  active ? "border-accent bg-accent text-accent-ink" : "border-line bg-paper-raised hover:border-accent hover:text-accent"
                }`}
              >
                {label}
              </button>
            );
          })}
          {!startDate && <span className="text-xs text-ink-soft">（没选开始日期就从今天算）</span>}
        </div>
      </div>

      <TextArea label="简介" name="summary" defaultValue={values.summary} maxLength={4000} rows={4} errors={err.summary} hint="会显示在卡片主页上。" />

      <PostcardStylePicker defaultValue={values.postcardStyle} errors={err.postcardStyle} />

      <TagPicker defaultValue={values.tags} errors={err.tags} />

      {canChangeVisibility && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1.5 text-sm font-medium">谁能看到</legend>
          {TRIP_VISIBILITIES.map((v) => (
            <label key={v} className="flex cursor-pointer gap-3 rounded-md border border-line bg-paper-raised px-3 py-2.5 has-[:checked]:border-accent">
              <input type="radio" name="visibility" value={v} defaultChecked={values.visibility === v} className="mt-1 accent-[var(--accent)]" />
              <span className="flex flex-col">
                <span className="text-sm font-semibold">{visibilityLabel[v]}</span>
                <span className="text-sm text-ink-soft">{visibilityHint[v]}</span>
              </span>
            </label>
          ))}
          {err.visibility && <p className="text-sm text-danger">{err.visibility[0]}</p>}
        </fieldset>
      )}

      <div>
        <SubmitButton pending={pending}>{editing ? "保存修改" : "创建旅行"}</SubmitButton>
      </div>
    </form>
  );
}

function PostcardStylePicker({ defaultValue, errors }: { defaultValue: string; errors?: string[] }) {
  const [style, setStyle] = useState(defaultValue);
  const options = [
    { id: "", label: "自动", gradient: "conic-gradient(from 90deg, #b8422f, #2b6e59, #447b96, #426487, #2c3556, #b8422f)" },
    ...POSTCARD_THEMES.map((t) => ({ id: t.id as string, label: t.label, gradient: t.gradient })),
  ];
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1.5 text-sm font-medium">明信片风格</legend>
      <input type="hidden" name="postcardStyle" value={style} />
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {options.map((o) => {
          const active = style === o.id;
          return (
            <button
              key={o.id || "auto"}
              type="button"
              onClick={() => setStyle(o.id)}
              aria-pressed={active}
              className={`flex flex-col overflow-hidden rounded-xl border-2 text-xs transition ${
                active ? "border-accent shadow-sm" : "border-line hover:border-ink-soft"
              }`}
            >
              <span aria-hidden className="h-10 w-full" style={{ background: o.gradient }} />
              <span className={`px-1 py-1.5 ${active ? "font-semibold text-ink" : "text-ink-soft"}`}>{o.label}</span>
            </button>
          );
        })}
      </div>
      <p className="text-xs text-ink-soft">没有封面照片时，明信片用这个配色。“自动”会按目的地挑选。</p>
      {errors && <p className="text-sm text-danger">{errors[0]}</p>}
    </fieldset>
  );
}

function TagPicker({ defaultValue, errors }: { defaultValue: string[]; errors?: string[] }) {
  const [tags, setTags] = useState<string[]>(defaultValue);
  const [custom, setCustom] = useState("");
  const full = tags.length >= TRIP_TAG_MAX;
  const extraTags = tags.filter((t) => !(SUGGESTED_TRIP_TAGS as readonly string[]).includes(t));

  function toggle(tag: string) {
    setTags((list) => (list.includes(tag) ? list.filter((t) => t !== tag) : list.length >= TRIP_TAG_MAX ? list : [...list, tag]));
  }

  function addCustom() {
    const tag = custom.trim().replace(/^#/, "").slice(0, TRIP_TAG_LEN);
    if (!tag) return;
    if (!tags.includes(tag) && !full) setTags([...tags, tag]);
    setCustom("");
  }

  const chip = (tag: string, active: boolean, onClick: () => void, extra?: string) => (
    <button
      key={tag}
      type="button"
      onClick={onClick}
      aria-pressed={active}
      disabled={!active && full}
      className={`rounded-full border px-3 py-1.5 text-xs font-medium transition disabled:opacity-40 ${
        active ? "border-accent bg-accent text-accent-ink" : "border-line bg-paper-raised hover:border-accent hover:text-accent"
      }`}
    >
      #{tag}
      {extra}
    </button>
  );

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1.5 text-sm font-medium">
        旅行标签 <span className="font-normal text-ink-soft">（可选，最多 {TRIP_TAG_MAX} 个）</span>
      </legend>
      {tags.map((t) => (
        <input key={t} type="hidden" name="tags" value={t} />
      ))}
      <div className="flex flex-wrap gap-2">
        {SUGGESTED_TRIP_TAGS.map((t) => chip(t, tags.includes(t), () => toggle(t)))}
        {extraTags.map((t) => chip(t, true, () => toggle(t), " ✕"))}
      </div>
      <div className="flex gap-2">
        <input
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addCustom();
            }
          }}
          maxLength={TRIP_TAG_LEN}
          disabled={full}
          placeholder={full ? "标签已满" : "自己写一个，例如：第一次出国"}
          className="min-w-0 flex-1 rounded-xl border border-line bg-paper-raised px-3 py-2 text-sm outline-none focus:border-accent disabled:opacity-50"
        />
        <button
          type="button"
          onClick={addCustom}
          disabled={full || !custom.trim()}
          className="shrink-0 rounded-xl border border-line px-4 py-2 text-sm font-medium hover:border-accent hover:text-accent disabled:opacity-40"
        >
          添加
        </button>
      </div>
      {errors && <p className="text-sm text-danger">{errors[0]}</p>}
    </fieldset>
  );
}
