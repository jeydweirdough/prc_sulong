import * as React from "react";
import { AlertTriangle, Check, CircleDashed, Clock, Lock, type LucideIcon } from "lucide-react";
import { cn } from "@/shared/lib/utils";

export type Tone = "neutral" | "primary" | "success" | "warning" | "danger" | "solid";

const toneClass: Record<Tone, string> = {
  neutral: "border-transparent bg-surface-2 text-ink-3",
  primary: "border-transparent bg-primary-soft text-primary",
  success: "border-transparent bg-success-soft text-success",
  warning: "border-transparent bg-warning-soft text-warning",
  danger: "border-transparent bg-danger-soft text-danger",
  solid: "border-primary bg-primary text-primary-ink",
};

/**
 * Printed badge: square, Archivo Narrow caps, a 7 px square lamp before the word.
 * Text first, always; the lamp and colour reinforce the word, never replace it.
 * Text first, always; the lamp and colour reinforce the word, never replace it.
 * Pass `icon` to show an icon instead of the lamp, or `icon={null}` for an identifier with no lamp.
 */
export function StatusTag({
  tone = "neutral",
  icon,
  children,
  className,
}: {
  tone?: Tone;
  icon?: LucideIcon | null;
  children: React.ReactNode;
  className?: string;
}) {
  const Icon = icon ?? null;
  const lamp = icon === undefined;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-2xs leading-5 font-semibold whitespace-nowrap",
        toneClass[tone],
        className,
      )}
    >
      {Icon ? <Icon aria-hidden className="size-3.5" strokeWidth={2.5} /> : null}
      {lamp ? <span aria-hidden className="size-[7px] shrink-0 rounded-full bg-current" /> : null}
      {children}
    </span>
  );
}

export const StatusIcons = { Check, Clock, Lock, CircleDashed, AlertTriangle };
