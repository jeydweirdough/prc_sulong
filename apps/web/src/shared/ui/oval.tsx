import * as React from "react";
import { Check } from "lucide-react";
import { cn } from "@/shared/lib/utils";

/**
 * The answer-sheet oval: the one expressive motif (visual-direction.md).
 * Empty outline when open, filled solid when done/selected. Used for exam choices,
 * goal checks, streak days and question navigator cells.
 */
export function Oval({
  filled = false,
  size = "md",
  letter,
  check = false,
  ring = false,
  dashed = false,
  className,
}: {
  filled?: boolean;
  size?: "xs" | "sm" | "md" | "lg";
  letter?: string;
  check?: boolean;
  ring?: boolean;
  dashed?: boolean;
  className?: string;
}) {
  const dims = {
    xs: "h-3 w-3 border-[1.5px]",
    sm: "h-5 w-5 border-2",
    md: "h-6 w-6 border-2",
    lg: "size-10 border-2 text-sm",
  }[size];
  return (
    <span
      aria-hidden
      className={cn(
        "motion-state inline-grid shrink-0 place-items-center rounded-full font-bold",
        dims,
        dashed ? "border-dashed" : "border-solid",
        filled ? "border-primary bg-primary text-primary-ink" : "border-ink-3 bg-surface text-ink-2",
        ring && "outline-2 outline-offset-2 outline-primary",
        className,
      )}
    >
      {letter ?? (check && filled ? <Check className="size-3.5" strokeWidth={3} /> : null)}
    </span>
  );
}
