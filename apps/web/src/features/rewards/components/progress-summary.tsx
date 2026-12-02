import Link from "next/link";
import { Check, ChevronRight, Flame } from "lucide-react";
import type { ProgressSummary as Summary, StreakDay } from "@sulong/contracts";
import { ProgressBar } from "@/shared/ui/progress-bar";
import { StatusTag } from "@/shared/ui/status-tag";
import { Skeleton } from "@/shared/ui/skeleton";
import { num, weekdayInitial, weekdayLong } from "@/shared/lib/format";
import { cn } from "@/shared/lib/utils";

const DAY_TEXT: Record<StreakDay["state"], string> = {
  studied: "studied",
  rest: "rest day",
  missed: "not studied",
  today: "today",
  future: "upcoming",
};

/** Seven round day markers. Missed and rest days are plain empty circles: no warning colors, no punishing copy. */
export function StreakWeek({ week, className }: { week: StreakDay[]; className?: string }) {
  return (
    <ol className={cn("flex gap-1.5", className)} aria-label="This week">
      {week.map((d) => (
        <li
          key={d.date}
          className={cn("flex flex-col items-center gap-1 text-2xs text-ink-3", d.state === "today" && "font-semibold text-ink")}
        >
          <span
            aria-hidden
            className={cn(
              "grid size-7 place-items-center border-2",
              d.state === "studied" && "border-primary bg-primary text-primary-ink",
              d.state === "today" && "border-primary bg-surface",
              d.state === "rest" && "border-dashed border-line-strong bg-surface",
              (d.state === "missed" || d.state === "future") && "border-transparent bg-surface-2",
            )}
          >
            {d.state === "studied" ? <Check className="size-3.5" strokeWidth={3} /> : null}
          </span>
          <span aria-hidden>{weekdayInitial(d.date)}</span>
          <span className="sr-only">
            {weekdayLong(d.date)}: {DAY_TEXT[d.state]}
          </span>
        </li>
      ))}
    </ol>
  );
}

function streakText(days: number) {
  return days > 0 ? `${days}-day streak` : "Start a streak";
}

/** Level, rank, XP to next level and the streak, as a soft card. Kept visibly smaller than Exam Readiness. */
export function ProgressSummary({
  progress,
  href,
  className,
}: {
  progress: Summary;
  href?: string;
  className?: string;
}) {
  const toNext = `${num(progress.xp_to_next_level)} XP to Level ${progress.next_level}`;
  const label = `Your Progress: Level ${progress.level}, ${progress.rank.name} rank, ${toNext}. ${streakText(progress.streak.current_days)}.${href ? " Opens Rewards." : ""}`;
  const body = (
    <>
      <span className="flex items-center gap-3">
        <span
          aria-hidden
          className="tnum grid size-12 shrink-0 place-items-center bg-primary text-lg font-bold text-primary-ink"
        >
          {progress.level}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-xs text-ink-3">Your Progress</span>
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-[0.9375rem] font-semibold">Level {progress.level}</span>
            <StatusTag tone="primary" icon={null}>
              {progress.rank.name}
            </StatusTag>
          </span>
        </span>
        {href ? <ChevronRight aria-hidden className="size-5 text-ink-4" /> : null}
      </span>
      <span className="mt-4 block">
        <span className="mb-1.5 flex items-baseline justify-between gap-2 text-xs text-ink-3">
          <span>To Level {progress.next_level}</span>
          <span className="tnum">
            <span className="text-sm font-semibold text-ink">{num(progress.xp_to_next_level)}</span> XP
          </span>
        </span>
        <ProgressBar value={progress.xp_into_level} max={progress.xp_for_next_level} />
      </span>
      <span className="mt-4 block bg-surface-2 px-3 pt-2.5 pb-3">
        <span className="mb-2 flex items-center gap-1.5 text-xs text-ink-3">
          <Flame aria-hidden className="size-4 text-warning" />
          <span>Streak</span>
          <span className="ml-auto text-sm text-ink">
            {progress.streak.current_days > 0 ? (
              <>
                <span className="tnum font-semibold">{progress.streak.current_days}</span> day streak
              </>
            ) : (
              streakText(0)
            )}
          </span>
        </span>
        <StreakWeek week={progress.streak.week} className="justify-between" />
      </span>
    </>
  );
  const cls = cn("card block p-4 no-underline md:p-5", href && "motion-state hover:border-line-strong", className);
  if (!href) return <div className={cls}>{body}</div>;
  return (
    <Link href={href} className={cls} aria-label={label}>
      <span aria-hidden className="contents">
        {body}
      </span>
    </Link>
  );
}

export function ProgressSummarySkeleton({ className }: { className?: string }) {
  return (
    <div aria-busy="true" className={cn("card flex flex-col gap-3 p-4 md:p-5", className)}>
      <span className="flex items-center gap-3">
        <Skeleton className="size-12" />
        <Skeleton className="h-4 w-2/5" />
      </span>
      <Skeleton className="h-2.5" />
      <Skeleton className="h-16" />
    </div>
  );
}
