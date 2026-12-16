"use client";

import { useFormStatus } from "react-dom";
import { startTransition, useActionState, type FormEvent, type ReactNode } from "react";
import type { FormState } from "@/lib/form-state";

export function Field({
  label,
  name,
  type = "text",
  errors,
  hint,
  ...rest
}: {
  label: string;
  name: string;
  type?: string;
  errors?: string[];
  hint?: string;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, "name" | "type">) {
  const id = `f-${name}`;
  const describedBy = errors?.length ? `${id}-err` : hint ? `${id}-hint` : undefined;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <input
        id={id}
        name={name}
        type={type}
        aria-invalid={errors?.length ? true : undefined}
        aria-describedby={describedBy}
        className="rounded-md border border-line bg-paper-raised px-3 py-2 text-base outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/25 aria-[invalid]:border-danger"
        {...rest}
      />
      {errors?.length ? (
        <p id={`${id}-err`} className="text-sm text-danger">
          {errors[0]}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-sm text-ink-soft">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function SubmitButton({
  children,
  variant = "primary",
  pending: pendingProp,
}: {
  children: ReactNode;
  variant?: "primary" | "danger" | "quiet";
  /** Required with useEditFormAction (useFormStatus only tracks <form action>). */
  pending?: boolean;
}) {
  const status = useFormStatus();
  const pending = pendingProp ?? status.pending;
  const styles = {
    primary: "bg-accent text-accent-ink hover:opacity-90",
    danger: "bg-danger text-paper-raised hover:opacity-90",
    quiet: "border border-line bg-paper-raised hover:border-ink-soft",
  }[variant];
  return (
    <button
      type="submit"
      disabled={pending}
      className={`rounded-md px-4 py-2.5 text-sm font-semibold transition disabled:cursor-wait disabled:opacity-60 ${styles}`}
    >
      {pending ? "处理中…" : children}
    </button>
  );
}

export function FormMessage({ state }: { state: FormState }) {
  if (!state.message) return null;
  return (
    <p
      role="status"
      aria-live="polite"
      className={`rounded-md border px-3 py-2 text-sm ${
        state.ok ? "border-ok/40 text-ok" : "border-danger/40 text-danger"
      }`}
    >
      {state.message}
    </p>
  );
}

const controlClass =
  "rounded-md border border-line bg-paper-raised px-3 py-2 text-base outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/25 aria-[invalid]:border-danger";

export function TextArea({
  label,
  name,
  errors,
  hint,
  ...rest
}: {
  label: string;
  name: string;
  errors?: string[];
  hint?: string;
} & Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, "name">) {
  const id = `f-${name}`;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <textarea
        id={id}
        name={name}
        aria-invalid={errors?.length ? true : undefined}
        aria-describedby={errors?.length ? `${id}-err` : hint ? `${id}-hint` : undefined}
        className={controlClass}
        {...rest}
      />
      {errors?.length ? (
        <p id={`${id}-err`} className="text-sm text-danger">
          {errors[0]}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-sm text-ink-soft">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function Select({
  label,
  name,
  errors,
  hint,
  children,
  ...rest
}: {
  label: string;
  name: string;
  errors?: string[];
  hint?: ReactNode;
  children: ReactNode;
} & Omit<React.SelectHTMLAttributes<HTMLSelectElement>, "name">) {
  const id = `f-${name}`;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <select
        id={id}
        name={name}
        aria-invalid={errors?.length ? true : undefined}
        className={controlClass}
        {...rest}
      >
        {children}
      </select>
      {errors?.length ? (
        <p className="text-sm text-danger">{errors[0]}</p>
      ) : hint ? (
        <div className="text-sm text-ink-soft">{hint}</div>
      ) : null}
    </div>
  );
}

/**
 * Like useActionState, but for edit forms with uncontrolled fields: submits
 * via onSubmit so React does not auto-reset the form after the action.
 * (A reset puts <select> back on its first option and throws away what the
 * user typed when validation fails.)
 */
export function useEditFormAction(
  action: (prev: FormState, formData: FormData) => Promise<FormState>,
  initial: FormState,
) {
  const [state, dispatch, pending] = useActionState(action, initial);
  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    const formData = new FormData(e.currentTarget);
    startTransition(() => dispatch(formData));
  }
  return [state, onSubmit, pending] as const;
}
