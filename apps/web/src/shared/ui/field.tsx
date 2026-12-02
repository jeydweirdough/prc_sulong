"use client";

import * as React from "react";
import { cn } from "@/shared/lib/utils";

/** Field: label above, optional hint, control, error below. Validation messages come from Zod or the API envelope. */
export function Field({
  id,
  label,
  hint,
  error,
  optional,
  children,
  className,
}: {
  id: string;
  label: React.ReactNode;
  hint?: React.ReactNode;
  error?: string | null;
  optional?: boolean;
  children: (props: { id: string; "aria-describedby"?: string; "aria-invalid"?: boolean }) => React.ReactNode;
  className?: string;
}) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errId = error ? `${id}-error` : undefined;
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={id} className="label">
        {label}
        {optional ? <span className="tracking-normal normal-case"> (optional)</span> : null}
      </label>
      {hint ? (
        <p id={hintId} className="text-xs text-ink-2">
          {hint}
        </p>
      ) : null}
      {children({ id, "aria-describedby": cn(hintId, errId) || undefined, "aria-invalid": error ? true : undefined })}
      {error ? (
        <p id={errId} className="text-xs font-semibold text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

const controlBase =
  "motion-state min-h-11 w-full rounded-[var(--radius-control)] border border-line bg-surface px-3.5 text-[1rem] text-ink placeholder:text-ink-3 hover:border-ink-3 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary-fill/50 focus-visible:outline-none aria-invalid:border-danger disabled:bg-surface-2 disabled:text-ink-3 [&[readonly]]:border-dashed [&[readonly]]:bg-surface-2 [&[readonly]]:text-ink-2";

export function TextInput({ className, ...props }: React.ComponentProps<"input">) {
  return <input className={cn(controlBase, className)} {...props} />;
}

export function NativeSelect({ className, children, ...props }: React.ComponentProps<"select">) {
  return (
    <select className={cn(controlBase, "appearance-auto pr-8", className)} {...props}>
      {children}
    </select>
  );
}

/** A form-level error summary, announced when it appears. */
export function FormError({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-sm text-danger-deep">
      {message}
    </p>
  );
}

/**
 * Choice cards with radio semantics (A07 level and goal size). Uses native radios,
 * so arrow keys and labels work, with the answer-sheet oval as the indicator.
 */
export function ChoiceCards<T extends string>({
  name,
  legend,
  value,
  onChange,
  options,
  error,
  hint,
}: {
  name: string;
  legend: string;
  value: T | null;
  onChange: (v: T) => void;
  options: { value: T; label: string; description?: string }[];
  error?: string | null;
  hint?: string;
}) {
  const errId = error ? `${name}-error` : undefined;
  const hintId = hint ? `${name}-hint` : undefined;
  return (
    <fieldset className="flex flex-col gap-2" aria-describedby={cn(hintId, errId) || undefined}>
      <legend className="label mb-1.5">{legend}</legend>
      {hint ? (
        <p id={hintId} className="-mt-1 mb-1 text-xs text-ink-2">
          {hint}
        </p>
      ) : null}
      {options.map((o) => {
        const checked = value === o.value;
        return (
          <label
            key={o.value}
            className={cn(
              "motion-state flex min-h-[56px] cursor-pointer items-center gap-3 rounded-[var(--radius-control)] border bg-surface px-3.5 py-2.5 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary-fill",
              checked ? "border-primary bg-primary-soft" : "border-line-strong hover:bg-surface-2",
            )}
          >
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={checked}
              onChange={() => onChange(o.value)}
              className="sr-only"
            />
            <span
              aria-hidden
              className={cn(
                "motion-state grid size-6 shrink-0 place-items-center rounded-full border-2",
                checked ? "border-primary bg-primary" : "border-ink-3",
              )}
            />
            <span className="flex flex-col">
              <span className="font-semibold">{o.label}</span>
              {o.description ? <span className="text-xs text-ink-2">{o.description}</span> : null}
            </span>
          </label>
        );
      })}
      {error ? (
        <p id={errId} className="text-xs font-semibold text-danger">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}

/** Multi-line text control with the same token styling (admin editors). */
export function TextArea({ className, ...props }: React.ComponentProps<"textarea">) {
  return <textarea className={cn(controlBase, "min-h-24 py-2.5 leading-relaxed", className)} {...props} />;
}

/** A labelled checkbox row with a 44 px hit area. */
export function Checkbox({
  label,
  className,
  ...props
}: Omit<React.ComponentProps<"input">, "type"> & { label: React.ReactNode }) {
  return (
    <label className={cn("inline-flex min-h-11 cursor-pointer items-center gap-2.5 text-sm", className)}>
      <input type="checkbox" className="size-[18px] shrink-0 accent-[var(--success-fill)]" {...props} />
      <span>{label}</span>
    </label>
  );
}
