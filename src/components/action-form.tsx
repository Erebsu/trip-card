"use client";

import { useActionState, type ReactNode } from "react";
import { FormMessage, SubmitButton } from "@/components/form";
import { CardUrlReveal } from "@/components/card-url";
import { initialFormState, type FormState } from "@/lib/form-state";

type Action = (prev: FormState, formData: FormData) => Promise<FormState>;

/**
 * A single-button form for a server action. With `confirm`, the button first
 * expands an inline confirmation (a native <details>, no dialog needed).
 */
export function ActionForm({
  action,
  hidden,
  label,
  variant = "quiet",
  confirm,
  confirmLabel,
}: {
  action: Action;
  hidden: Record<string, string>;
  label: string;
  variant?: "primary" | "danger" | "quiet";
  confirm?: ReactNode;
  confirmLabel?: string;
}) {
  const [state, formAction] = useActionState(action, initialFormState);

  const form = (
    <form action={formAction} className="flex flex-col gap-3">
      {Object.entries(hidden).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <div>
        <SubmitButton variant={variant}>{confirm ? (confirmLabel ?? `确认${label}`) : label}</SubmitButton>
      </div>
    </form>
  );

  return (
    <div className="flex flex-col gap-3">
      <FormMessage state={state} />
      {state.cardUrl && <CardUrlReveal url={state.cardUrl} />}
      {confirm ? (
        <details className="group">
          <summary
            className={`inline-block cursor-pointer list-none rounded-md px-4 py-2.5 text-sm font-semibold select-none [&::-webkit-details-marker]:hidden ${
              variant === "danger"
                ? "border border-danger/50 text-danger hover:bg-danger/5"
                : variant === "primary"
                  ? "bg-accent text-accent-ink hover:opacity-90 group-open:bg-paper-raised group-open:text-ink group-open:ring-1 group-open:ring-line"
                  : "border border-line bg-paper-raised hover:border-ink-soft"
            }`}
          >
            <span className="group-open:hidden">{label}</span>
            <span className="hidden group-open:inline">取消</span>
          </summary>
          <div className="mt-3 flex flex-col gap-3 rounded-md border border-line bg-paper-raised p-4 text-sm">
            <div className="text-ink-soft">{confirm}</div>
            {form}
          </div>
        </details>
      ) : (
        form
      )}
    </div>
  );
}
