"use client";

import { useRef } from "react";
import type { Choice, ChoiceKey, ItemFeedback } from "@sulong/contracts";
import { cn } from "@/shared/lib/utils";
import { Mark } from "@/shared/ui/mark";
import { Oval } from "@/shared/ui/oval";

/**
 * Answer-sheet choices with radio semantics: lettered ovals that fill when selected.
 * Rows are divided by hairline rules on the leaf, never boxed; full-row targets of at least 52 px, roving tabindex, arrow keys move and select.
 * With feedback, the correct and the selected answers are labelled in text.
 */
export function ChoiceList({
  choices,
  selected,
  onSelect,
  labelledBy,
  feedback,
  locked = false,
}: {
  choices: Choice[];
  selected: ChoiceKey | null;
  onSelect: (key: ChoiceKey) => void;
  labelledBy: string;
  feedback?: ItemFeedback | null;
  locked?: boolean;
}) {
  const refs = useRef<(HTMLDivElement | null)[]>([]);
  const selectedIndex = choices.findIndex((c) => c.key === selected);
  const focusIndex = selectedIndex >= 0 ? selectedIndex : 0;

  const move = (from: number, delta: number) => {
    const next = (from + delta + choices.length) % choices.length;
    refs.current[next]?.focus();
    if (!locked) onSelect(choices[next].key);
  };

  return (
    <div role="radiogroup" aria-labelledby={labelledBy} aria-disabled={locked || undefined} className="flex flex-col border-y border-line">
      {choices.map((c, i) => {
        const isSelected = c.key === selected;
        const isCorrect = feedback?.correct_key === c.key;
        const wrongPick = feedback && isSelected && !isCorrect;
        return (
          <div
            key={c.key}
            ref={(el) => {
              refs.current[i] = el;
            }}
            role="radio"
            aria-checked={isSelected}
            aria-disabled={locked || undefined}
            tabIndex={i === focusIndex ? 0 : -1}
            onClick={() => !locked && onSelect(c.key)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown" || e.key === "ArrowRight") {
                e.preventDefault();
                move(i, 1);
              } else if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
                e.preventDefault();
                move(i, -1);
              } else if (e.key === " " || e.key === "Enter") {
                e.preventDefault();
                if (!locked) onSelect(c.key);
              }
            }}
            className={cn(
              "motion-state relative flex min-h-[52px] items-center gap-3 border-t border-line px-2 py-2.5 select-none first:border-t-0",
              "focus-visible:outline-offset-[-2px]",
              locked ? "cursor-default" : "cursor-pointer hover:bg-surface-2",
              isSelected && !feedback && "bg-primary-soft",
              isCorrect && "bg-success-soft",
              wrongPick && "bg-danger-soft",
            )}
          >
            <Oval size="lg" letter={c.key} filled={isSelected} />
            <span className="min-w-0 flex-1 text-base leading-snug">{c.text}</span>
            {isCorrect ? (
              <span className="flex shrink-0 items-center gap-1.5 font-label text-2xs font-bold text-success">
                <Mark kind="tick" />
                Correct
              </span>
            ) : wrongPick ? (
              <span className="flex shrink-0 items-center gap-1.5 font-label text-2xs font-bold text-danger-deep">
                <Mark kind="cross" />
                Your answer
              </span>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
