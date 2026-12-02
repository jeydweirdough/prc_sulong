import Link from "next/link";
import { Check, ChevronRight, Target } from "lucide-react";
import type { GoalKind, GoalProgress } from "@sulong/contracts";
import { ProgressBar } from "@/shared/ui/progress-bar";
import { num } from "@/shared/lib/format";
import { cn } from "@/shared/lib/utils";
import { STATUS } from "@/shared/content";
import { Pill, Tile } from "@/shared/ui/kit";

/** Where each goal kind leads: the activity that advances it. */
export const GOAL_HREF: Record<GoalKind, string> = {
  answer_questions: "/exams/practice",
  review_incorrect: "/exams/review",
  complete_practice: "/exams/practice",
  complete_challenge: "/exams/challenge",
  complete_mock: "/exams/mock-board",
  study_minutes: "/exams/practice",
};

export function goalsMeta(goals: GoalProgress[]) {
  const done = goals.filter((g) => g.completed).length;
  return done === goals.length && goals.length > 0 ? "All done for today" : `${done} of ${goals.length} done`;
}

/** Goal rows: a round icon (check when done), "12 of 20" plus a rounded bar, the XP value and a text done state. */
export function GoalList({ goals, linked = true }: { goals: GoalProgress[]; linked?: boolean }) {
  return (
    <ul className="divide-y divide-line">
      {goals.map((g) => {
        const done = g.completed || g.progress >= g.target;
        const canLink = linked && !done;
        const inner = (
          <>
            <Tile icon={done ? Check : Target} tone={done ? "solid" : "primary"} size="sm" round />
            <span className="sr-only">{done ? "Completed:" : "Not completed:"}</span>
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline gap-2">
                <span className={cn("min-w-0 flex-1 text-[0.9375rem] leading-snug font-semibold", done && "text-ink-2")}>{g.title}</span>
                {g.xp > 0 ? (
                  <Pill tone={done ? "neutral" : "primary"} className="self-start">
                    {done ? `${num(g.xp)} XP earned` : `+${num(g.xp)} XP`}
                  </Pill>
                ) : null}
              </span>
              {done ? (
                <span className="mt-0.5 block text-xs font-medium text-success">{STATUS.done}</span>
              ) : (
                <>
                  <span className="tnum mt-0.5 block text-xs text-ink-3">
                    <span className="font-semibold text-ink">{g.progress}</span> of {g.target}
                  </span>
                  {g.target > 1 ? <ProgressBar value={g.progress} max={g.target} size="sm" className="mt-2" /> : null}
                </>
              )}
            </span>
            {canLink ? <ChevronRight aria-hidden className="size-4 shrink-0 text-ink-4" /> : null}
          </>
        );
        const cls = "flex min-h-16 items-center gap-3 py-3";
        return (
          <li key={g.id}>
            {canLink ? (
              <Link href={GOAL_HREF[g.kind]} className={cn(cls, "group no-underline [&:hover_.font-semibold]:underline")}>
                {inner}
              </Link>
            ) : (
              <div className={cls}>{inner}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
