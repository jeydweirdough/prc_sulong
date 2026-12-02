"use client";

import Link from "next/link";
import { Bell } from "lucide-react";
import type { GoalProgress, Overview } from "@sulong/contracts";
import { GOAL_HREF } from "@/features/progress/components/goal-list";
import { useExams } from "@/features/exams/api/exams";
import { useUnreadCount } from "@/shared/components/app-shell";
import { ERRORS, INDEPENDENCE_STATEMENT, MODE_LABEL, TERMS } from "@/shared/content";
import { SubjectThumb } from "@/shared/illustrations/subject-thumb";
import { durationLong, ofCount } from "@/shared/lib/format";
import { cn } from "@/shared/lib/utils";
import { Skeleton } from "@/shared/ui/skeleton";
import { ErrorState } from "@/shared/ui/states";
import { useOverview } from "../api/overview";
import { examHref } from "./next-step-card";

/* ------------------------------------------------------------------ plan maths */

/** Share of today's goals done, 0–100, counting partial progress. */
function planPercent(goals: GoalProgress[]): number {
  if (!goals.length) return 0;
  const sum = goals.reduce((s, g) => s + (g.completed ? 1 : Math.min(1, g.progress / Math.max(1, g.target))), 0);
  return Math.round((sum / goals.length) * 100);
}

function planMessage(p: number, hasGoals: boolean): string {
  if (!hasGoals) return "Your plan for today is on its way";
  if (p >= 100) return "Great, today's plan is all done";
  if (p >= 50) return "Great, your plan for today is almost done";
  if (p > 0) return "Good start, keep today's plan going";
  return "Your plan for today is ready";
}

interface PlanItem {
  key: string;
  title: string;
  sub: string;
  href: string;
  thumb?: string;
}

/** Today's plan, most actionable first: next exam, open goals, review topics. */
function planItems(o: Overview, fallbackExam?: PlanItem): PlanItem[] {
  const items: PlanItem[] = [];
  const exam = o.next_step.exam;
  if (exam) {
    items.push({
      key: `exam-${exam.id}`,
      title: exam.title,
      sub: `${MODE_LABEL[exam.mode]} · ${durationLong(exam.duration_seconds)}`,
      href: examHref(exam),
      thumb: exam.subject?.name ?? exam.title,
    });
  } else if (fallbackExam) {
    items.push(fallbackExam);
  }
  for (const g of [...o.daily_goals].sort((a, b) => Number(a.completed) - Number(b.completed))) {
    items.push({
      key: `goal-${g.id}`,
      title: g.title,
      sub: g.completed ? "Done" : ofCount(g.progress, g.target),
      href: GOAL_HREF[g.kind],
    });
  }
  for (const t of o.review_topics) {
    items.push({
      key: `topic-${t.topic_id}`,
      title: `Review ${t.topic}`,
      sub: `${t.accuracy_pct}% accuracy`,
      href: "/exams/review",
      thumb: t.subject,
    });
  }
  return items;
}

/* ------------------------------------------------------------------ pieces */

function Ring({ value }: { value: number }) {
  const r = 26;
  const c = 2 * Math.PI * r;
  return (
    <div role="img" aria-label={`${value}% of today's plan done`} className="relative grid size-[76px] shrink-0 place-items-center">
      <svg viewBox="0 0 64 64" className="absolute inset-0 size-full -rotate-90">
        <circle cx="32" cy="32" r={r} fill="none" strokeWidth="7" className="stroke-teal-2" />
        <circle
          cx="32"
          cy="32"
          r={r}
          fill="none"
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - (c * Math.min(100, value)) / 100}
          className="stroke-sun transition-[stroke-dashoffset] duration-700"
        />
      </svg>
      <span className="text-base font-semibold text-white">{value}%</span>
    </div>
  );
}

function PlanTile({ item, tone, tall }: { item: PlanItem; tone: "white" | "peach"; tall?: boolean }) {
  return (
    <Link
      href={item.href}
      className={cn(
        "motion-state flex flex-col rounded-3xl p-4 text-center no-underline shadow-card active:scale-[0.98]",
        tone === "white" ? "bg-surface" : "bg-peach",
        tall ? "min-h-[200px]" : "min-h-[112px] justify-center",
      )}
    >
      <span className="line-clamp-2 text-sm leading-snug font-semibold text-ink">{item.title}</span>
      <span className="mt-1 line-clamp-1 text-2xs text-ink-3">{item.sub}</span>
      {tall && item.thumb ? (
        <SubjectThumb name={item.thumb} size="fill" className="mt-auto aspect-[4/3] w-full rounded-2xl" />
      ) : null}
    </Link>
  );
}

function MoreTile({ count }: { count: number }) {
  return (
    <Link
      href="/calendar"
      className="motion-state flex min-h-[112px] flex-col items-center justify-center rounded-3xl bg-teal p-4 text-center text-white no-underline active:scale-[0.98]"
    >
      <span className="text-sm leading-snug font-semibold">
        Tap to view
        <br />
        your calendar
      </span>
      <span className="mt-1.5 text-2xs text-white/70">{count > 0 ? `+${count} more today` : "See your study days"}</span>
    </Link>
  );
}

function PlanGrid({ items }: { items: PlanItem[] }) {
  // Two staggered columns, as in the reference: short / tall on the left, tall / short on the right.
  const withThumb = items.filter((i) => i.thumb);
  const plain = items.filter((i) => !i.thumb);
  const tallA = withThumb[0];
  const tallB = withThumb[1];
  const shortA = plain[0];
  const shown = [shortA, tallA, tallB].filter(Boolean) as PlanItem[];
  const rest = items.length - shown.length;
  return (
    <div className="grid grid-cols-2 items-start gap-3">
      <div className="flex flex-col gap-3">
        {shortA ? <PlanTile item={shortA} tone="white" /> : null}
        {tallB ? <PlanTile item={tallB} tone="peach" tall /> : null}
      </div>
      <div className="flex flex-col gap-3">
        {tallA ? <PlanTile item={tallA} tone="peach" tall /> : null}
        <MoreTile count={rest} />
      </div>
    </div>
  );
}

function PlanSkeleton() {
  return (
    <div aria-hidden className="grid grid-cols-2 items-start gap-3">
      <div className="flex flex-col gap-3">
        <Skeleton className="h-28 rounded-3xl" />
        <Skeleton className="h-52 rounded-3xl" />
      </div>
      <div className="flex flex-col gap-3">
        <Skeleton className="h-52 rounded-3xl" />
        <Skeleton className="h-28 rounded-3xl" />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ screen */

/** B01 Home: headline, today's plan ring card, and a staggered "Today's Plan" grid. */
export function OverviewScreen() {
  const { data, isPending, isError, error, refetch, isRefetching } = useOverview();
  const unread = useUnreadCount();
  const practice = useExams("practice");
  const o = data?.overview;
  const failed = isError && !o;

  const firstPractice = practice.data?.find((e) => e.available);
  const fallbackExam: PlanItem | undefined = firstPractice
    ? {
        key: `exam-${firstPractice.id}`,
        title: firstPractice.title,
        sub: `${MODE_LABEL[firstPractice.mode]} · ${durationLong(firstPractice.duration_seconds)}`,
        href: examHref(firstPractice),
        thumb: firstPractice.subject?.name ?? firstPractice.title,
      }
    : undefined;

  const percent = o ? planPercent(o.daily_goals) : 0;
  const items = o ? planItems(o, fallbackExam) : [];

  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-6 px-5 pt-6 pb-8 md:max-w-[720px] md:px-6">
      <header className="flex items-start gap-3">
        <h1 className="flex-1 text-[1.625rem] leading-[1.2] font-bold tracking-[-0.01em] text-ink">
          Let&apos;s get you
          <br />
          more <span className="text-sun">Board-ready</span>
        </h1>
        <Link
          href="/home/notifications"
          aria-label={unread ? `${TERMS.notifications}, ${unread} unread` : TERMS.notifications}
          className="relative -mr-2 grid size-11 place-items-center text-teal md:hidden"
        >
          <Bell aria-hidden className="size-6" strokeWidth={2} />
          {unread ? <span aria-hidden className="absolute top-2.5 right-2.5 size-2.5 rounded-full border-2 border-bg bg-sun" /> : null}
        </Link>
      </header>

      <section aria-label="Today's plan progress" className="flex items-center gap-4 rounded-[28px] bg-teal p-5 text-white">
        {o ? (
          <>
            <div className="min-w-0 flex-1">
              <p className="text-base leading-snug font-medium">{planMessage(percent, o.daily_goals.length > 0)}</p>
              <Link
                href="/progress/goals"
                className="motion-state mt-4 inline-flex min-h-10 items-center rounded-xl bg-sun px-4 text-xs font-semibold text-white no-underline hover:bg-sun-deep"
              >
                View Goals
              </Link>
            </div>
            <Ring value={percent} />
          </>
        ) : failed ? (
          <div className="flex-1 [&_*]:text-white">
            <ErrorState message={ERRORS.overviewSection("today's plan")} error={error} onRetry={() => void refetch()} retrying={isRefetching} />
          </div>
        ) : (
          <>
            <div className="flex flex-1 flex-col gap-3">
              <Skeleton className="h-4 w-4/5 bg-surface/15" />
              <Skeleton className="h-4 w-3/5 bg-surface/15" />
              <Skeleton className="mt-2 h-10 w-28 rounded-xl bg-surface/15" />
            </div>
            <Skeleton className="size-[76px] rounded-full bg-surface/15" />
          </>
        )}
      </section>

      <section aria-labelledby="plan-h" aria-busy={isPending || undefined} className="flex flex-col gap-4">
        <h2 id="plan-h" className="text-lg font-bold text-ink">
          Today&apos;s Plan
        </h2>
        {o ? <PlanGrid items={items} /> : failed ? null : <PlanSkeleton />}
      </section>

      <p className="pt-1 text-center text-xs text-balance text-ink-3">{INDEPENDENCE_STATEMENT}</p>
    </div>
  );
}
