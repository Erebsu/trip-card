"use client";

import { Field, FormMessage, SubmitButton, TextArea, useEditFormAction } from "@/components/form";
import { initialFormState } from "@/lib/form-state";
import { TRIP_VISIBILITIES, visibilityHint, visibilityLabel, type TripVisibility } from "@/lib/trips";
import { createTrip, updateTrip } from "./actions";

export type TripFormValues = {
  id?: string;
  title: string;
  destination: string;
  startDate: string;
  endDate: string;
  summary: string;
  visibility: TripVisibility;
};

const empty: TripFormValues = {
  title: "",
  destination: "",
  startDate: "",
  endDate: "",
  summary: "",
  visibility: "private",
};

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

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5">
      {values.id && <input type="hidden" name="id" value={values.id} />}
      <FormMessage state={state} />
      <Field label="旅行名称" name="title" defaultValue={values.title} maxLength={120} required errors={err.title} placeholder="例如：京都赏樱" />
      <Field label="目的地" name="destination" defaultValue={values.destination} maxLength={200} errors={err.destination} placeholder="例如：日本 · 京都、大阪" />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="开始日期" name="startDate" type="date" defaultValue={values.startDate} errors={err.startDate} />
        <Field label="结束日期" name="endDate" type="date" defaultValue={values.endDate} errors={err.endDate} />
      </div>
      <TextArea label="简介" name="summary" defaultValue={values.summary} maxLength={4000} rows={5} errors={err.summary} hint="会显示在卡片主页上。" />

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
