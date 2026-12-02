"use client";

import * as React from "react";
import { Flag } from "lucide-react";
import { ProgressBar } from "@/shared/ui/progress-bar";
import type { AttemptItem } from "@sulong/contracts";
import { cn } from "@/shared/lib/utils";

export function navCounts(items: AttemptItem[]) {
  const answered = items.filter((i) => i.selected_key != null).length;
  const marked = items.filter((i) => i.marked).length;
  return { answered, unanswered: items.length - answered, marked };
}

function cellLabel(it: AttemptItem, current: boolean) {
  const parts = [`Question ${it.position}`, it.selected_key != null ? "answered" : "unanswered"];
  if (it.marked) parts.push("marked for review");
  if (current) parts.push("current");
  return parts.join(", ");
}

const fold = "absolute top-0 right-0 bg-success-fill [clip-path:polygon(0_0,100%_0,100%_100%)]";

/**
 * One item tab. Every state carries a mark as well as a colour:
 * current = struck in ink, answered = green wash plus a folded corner, marked = a flag, open = plain leaf.
 */
function ItemTab({
  it,
  current,
  onSelect,
  className,
  tabRef,
}: {
  it: AttemptItem;
  current: boolean;
  onSelect: (position: number) => void;
  className?: string;
  tabRef?: React.Ref<HTMLButtonElement>;
}) {
  const answered = it.selected_key != null;
  return (
    <button
      ref={tabRef}
      type="button"
      onClick={() => onSelect(it.position)}
      aria-label={cellLabel(it, current)}
      aria-current={current ? "step" : undefined}
      className={cn(
        "motion-state press measure relative grid h-11 min-w-11 place-items-center overflow-hidden rounded-xl border px-1 text-[0.9375rem]",
        current
          ? "border-primary bg-primary text-primary-ink"
          : answered
            ? "border-success-fill bg-success-soft text-success hover:border-success"
            : "border-line bg-surface text-ink-2 hover:border-line-strong hover:bg-surface-2",
        className,
      )}
    >
      {it.position}
      {answered && !current ? <span aria-hidden className={cn(fold, "size-2.5")} /> : null}
      {it.marked ? (
        <Flag
          aria-hidden
          className={cn("absolute bottom-0.5 left-0.5 size-3 fill-current", current ? "text-surface" : "text-warning")}
          strokeWidth={2}
        />
      ) : null}
    </button>
  );
}

/** The state key, held level and always visible beside the tabs it explains. */
function Legend({ className }: { className?: string }) {
  const swatch = "relative inline-block h-4 w-5 overflow-hidden rounded border";
  return (
    <ul aria-label="Legend" className={cn("flex flex-wrap gap-x-4 gap-y-1.5 font-label text-2xs font-bold text-ink-3", className)}>
      <li className="flex items-center gap-1.5">
        <span aria-hidden className={cn(swatch, "border-primary bg-primary")} /> Current
      </li>
      <li className="flex items-center gap-1.5">
        <span aria-hidden className={cn(swatch, "border-success-fill bg-success-soft")}>
          <span className={cn(fold, "size-2")} />
        </span>
        Answered
      </li>
      <li className="flex items-center gap-1.5">
        <span aria-hidden className={cn(swatch, "border-line-strong bg-surface")} /> Open
      </li>
      <li className="flex items-center gap-1.5">
        <Flag aria-hidden className="size-3.5 fill-current text-warning" /> Marked
      </li>
    </ul>
  );
}

/** B06 full grid (bottom sheet on mobile, side rail on desktop). */
export function QuestionNavigator({
  items,
  current,
  onSelect,
}: {
  items: AttemptItem[];
  current: number;
  onSelect: (position: number) => void;
}) {
  const c = navCounts(items);
  return (
    <div className="flex min-h-0 flex-col gap-3">
      <p className="measure text-sm text-ink-2">
        {c.answered} answered · {c.unanswered} open · {c.marked} marked
      </p>
      <Legend />
      <ol className="grid grid-cols-[repeat(auto-fill,minmax(44px,1fr))] gap-1.5 overflow-y-auto pr-1" aria-label="Questions">
        {items.map((it) => (
          <li key={it.position}>
            <ItemTab it={it} current={it.position === current} onSelect={onSelect} className="w-full" />
          </li>
        ))}
      </ol>
    </div>
  );
}

/**
 * Phone/tablet exam progress: one bar for answered questions. No per-question tabs here, so the
 * last question is never one tap away; the full list lives in the "All questions" sheet.
 */
export function ExamProgress({ items }: { items: AttemptItem[] }) {
  const c = navCounts(items);
  const label = `${c.answered} of ${items.length} answered`;
  return (
    <div className="flex items-center gap-3 border-b border-line bg-surface px-4 py-3 md:px-6">
      <ProgressBar value={c.answered} max={items.length} label={label} size="sm" className="flex-1" />
      <span aria-hidden className="text-xs whitespace-nowrap text-ink-3">
        <span className="font-semibold text-ink">{c.answered}</span>/{items.length} answered
      </span>
    </div>
  );
}
