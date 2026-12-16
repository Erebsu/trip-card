"use client";

import { useActionState } from "react";
import { CardUrlReveal } from "@/components/card-url";
import { Field, FormMessage, Select, SubmitButton, useEditFormAction } from "@/components/form";
import { initialFormState } from "@/lib/form-state";
import { claimCard, createCard, updateCard } from "./actions";

export function CreateCardForm() {
  const [state, action] = useActionState(createCard, initialFormState);
  return (
    <div className="flex flex-col gap-4">
      {state.cardUrl ? (
        <>
          <FormMessage state={state} />
          <CardUrlReveal url={state.cardUrl} />
        </>
      ) : (
        <FormMessage state={state} />
      )}
      <form action={action} className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1">
          <Field
            label="卡片名称（可选）"
            name="name"
            maxLength={60}
            placeholder="例如：Trip Card 01 A"
            errors={state.fieldErrors?.name}
          />
        </div>
        <SubmitButton>{state.cardUrl ? "再创建一张" : "创建卡片"}</SubmitButton>
      </form>
    </div>
  );
}

export type BindableTrip = { id: string; title: string; visibility: string; status: string };

export function CardSettingsForm({
  card,
  trips,
}: {
  card: { id: string; name: string; tripId: string; visibility: "public" | "private" };
  trips: BindableTrip[];
}) {
  const [state, onSubmit, pending] = useEditFormAction(updateCard, initialFormState);
  const err = state.fieldErrors ?? {};
  const tripIsListed = !card.tripId || trips.some((t) => t.id === card.tripId);

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5">
      <input type="hidden" name="id" value={card.id} />
      <FormMessage state={state} />
      <Field label="卡片名称" name="name" defaultValue={card.name} maxLength={60} errors={err.name} hint="只有你能看到。" />
      <Select
        label="展示哪段旅行"
        name="tripId"
        defaultValue={tripIsListed ? card.tripId : ""}
        errors={err.tripId}
        hint="随时可以换，不需要重写卡片。只能选你拥有或可编辑的旅行。"
      >
        <option value="">不展示旅行</option>
        {trips.map((t) => (
          <option key={t.id} value={t.id}>
            {t.title}
            {t.status === "archived" ? "（已归档）" : ""}
            {t.visibility === "private" ? "（私密）" : ""}
          </option>
        ))}
      </Select>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 text-sm font-medium">谁能看这张卡</legend>
        {(
          [
            ["public", "公开", "任何碰到卡的人都能看到绑定的旅行（私密旅行除外）。"],
            ["private", "只有我", "别人碰卡只会看到“未公开”。适合还没准备好的时候。"],
          ] as const
        ).map(([value, label, hint]) => (
          <label key={value} className="flex cursor-pointer gap-3 rounded-md border border-line bg-paper-raised px-3 py-2.5 has-[:checked]:border-accent">
            <input type="radio" name="visibility" value={value} defaultChecked={card.visibility === value} className="mt-1 accent-[var(--accent)]" />
            <span className="flex flex-col">
              <span className="text-sm font-semibold">{label}</span>
              <span className="text-sm text-ink-soft">{hint}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <div>
        <SubmitButton pending={pending}>保存</SubmitButton>
      </div>
    </form>
  );
}

export function ClaimCardForm({ token }: { token: string }) {
  const [state, action] = useActionState(claimCard, initialFormState);
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="token" value={token} />
      <FormMessage state={state} />
      <div>
        <SubmitButton>认领这张卡</SubmitButton>
      </div>
    </form>
  );
}
