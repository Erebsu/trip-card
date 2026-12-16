import { z } from "zod";

export const TRIP_VISIBILITIES = ["private", "unlisted", "public"] as const;
export const TRIP_STATUSES = ["active", "archived", "trashed"] as const;
export type TripVisibility = (typeof TRIP_VISIBILITIES)[number];
export type TripStatus = (typeof TRIP_STATUSES)[number];
export type TripRole = "owner" | "editor" | "viewer";

export const visibilityLabel: Record<TripVisibility, string> = {
  private: "私密",
  unlisted: "仅限链接",
  public: "公开",
};

export const visibilityHint: Record<TripVisibility, string> = {
  private: "只有你和协作者能看。别人碰你的卡也看不到内容。",
  unlisted: "拿到卡或链接的人能看，不会出现在你的公开主页。",
  public: "任何人都能看，会出现在你的公开主页。",
};

export const statusLabel: Record<TripStatus, string> = {
  active: "进行中",
  archived: "已归档",
  trashed: "回收站",
};

export const roleLabel: Record<TripRole, string> = {
  owner: "拥有者",
  editor: "可编辑",
  viewer: "只读",
};

const optionalText = (max: number, msg: string) =>
  z
    .string()
    .trim()
    .max(max, msg)
    .transform((v) => (v === "" ? null : v));

const optionalDate = z
  .union([z.literal(""), z.iso.date("日期格式不正确")])
  .transform((v) => (v === "" ? null : v));

/** Trip content fields. Mirrors the CHECK constraints in the core migration. */
export const tripContentSchema = z
  .object({
    title: z.string().trim().min(1, "请填写旅行名称").max(120, "名称最多 120 字"),
    destination: optionalText(200, "目的地最多 200 字"),
    startDate: optionalDate,
    endDate: optionalDate,
    summary: optionalText(4000, "简介最多 4000 字"),
  })
  .refine((t) => !t.startDate || !t.endDate || t.endDate >= t.startDate, {
    path: ["endDate"],
    message: "结束日期不能早于开始日期",
  });

export const visibilitySchema = z.enum(TRIP_VISIBILITIES, "请选择可见范围");

export function parseTripForm(formData: FormData) {
  return tripContentSchema.safeParse({
    title: formData.get("title") ?? "",
    destination: formData.get("destination") ?? "",
    startDate: formData.get("startDate") ?? "",
    endDate: formData.get("endDate") ?? "",
    summary: formData.get("summary") ?? "",
  });
}

/** "2026-04-01 – 2026-04-07", a single date, or null. Dates are plain calendar days. */
export function formatDateRange(start: string | null, end: string | null): string | null {
  const parts = (d: string) => d.split("-").map(Number) as [number, number, number];
  const full = (d: string) => {
    const [y, m, day] = parts(d);
    return `${y}年${m}月${day}日`;
  };
  if (start && end) {
    if (start === end) return full(start);
    const [ys, ms, ds] = parts(start);
    const [ye, me, de] = parts(end);
    if (ys === ye && ms === me) return `${ys}年${ms}月${ds}日 – ${de}日`;
    if (ys === ye) return `${ys}年${ms}月${ds}日 – ${me}月${de}日`;
    return `${full(start)} – ${full(end)}`;
  }
  if (start) return `${full(start)} 出发`;
  if (end) return `${full(end)} 结束`;
  return null;
}

export const uuidSchema = z.uuid();
