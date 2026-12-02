"use client";

import * as React from "react";
import Link from "next/link";
import { useId } from "react";
import { ChevronRight, Flame, ListChecks, Star, Target, Timer, Trophy, WifiOff } from "lucide-react";
import type { AttemptSummary, ExamCard, GoalProgress, ProgressSummary, Readiness, ReviewTopic } from "@sulong/contracts";
import { GOAL_HREF } from "@/features/progress/components/goal-list";
import { attemptStatus } from "@/features/exams/components/exam-activity-row";
import { MetaLine, PillButton, PillLink, ThumbRow } from "@/shared/ui/kit";
export { RowSkeletons } from "@/shared/ui/kit";
import { ACTIONS, MODE_LABEL, READINESS_DISCLAIMER, REASONS, STATUS, TERMS } from "@/shared/content";
import { durationLong, num, ofCount, pct, shortDate, signedPct } from "@/shared/lib/format";
import { cn } from "@/shared/lib/utils";
import { SubjectThumb } from "@/shared/illustrations/subject-thumb";
import { ProgressBar } from "@/shared/ui/progress-bar";
import { Skeleton } from "@/shared/ui/skeleton";
import { StatusTag } from "@/shared/ui/status-tag";
import { EmptyState } from "@/shared/ui/states";
import { examHref } from "./next-step-card";

/* ------------------------------------------------------------------ progress strip */

function streakText(days: number) {
  return days > 0 ? `${days}-day streak` : "Start a streak";
}

/** Compact Level / XP / streak strip. One link to Rewards with a full spoken summary. */
export function ProgressStrip({ progress }: { progress: ProgressSummary }) {
  const toNext = `${num(progress.xp_to_next_level)} XP to Level ${progress.next_level}`;
  const label = `Your Progress: Level ${progress.level}, ${progress.rank.name} rank, ${toNext}. ${streakText(progress.streak.current_days)}. Opens Rewards.`;
  const cell = "flex min-w-0 flex-1 items-center gap-2 px-2 py-3 first:pl-3 last:pr-3";
  const icon = "grid size-8 shrink-0 place-items-center [&_svg]:size-4";
  return (
    <Link href="/rewards" aria-label={label} className="card motion-state block no-underline hover:border-line-strong">
      <span aria-hidden className="flex divide-x divide-line">
        <span className={cell}>
          <span className={cn(icon, "bg-primary-soft text-primary")}>
            <Trophy />
          </span>
          <span className="min-w-0">
            <span className="block text-sm leading-tight font-semibold">Level {progress.level}</span>
            <span className="block truncate text-2xs text-ink-3">{progress.rank.name}</span>
          </span>
        </span>
        <span className={cn(cell, "flex-[1.2]")}>
          <span className={cn(icon, "bg-warning-soft text-warning")}>
            <Star />
          </span>
          <span className="min-w-0 flex-1">
            <span className="measure block text-sm leading-tight">
              {num(progress.total_xp)} <span className="text-2xs font-medium text-ink-3">XP</span>
            </span>
            <ProgressBar value={progress.xp_into_level} max={progress.xp_for_next_level} size="sm" className="mt-1" />
            <span className="mt-0.5 block truncate text-2xs text-ink-3">
              {num(progress.xp_to_next_level)} to Lv {progress.next_level}
            </span>
          </span>
        </span>
        <span className={cell}>
          <span className={cn(icon, "bg-danger-soft text-danger")}>
            <Flame />
          </span>
          <span className="min-w-0">
            <span className="block text-sm leading-tight font-semibold whitespace-nowrap">
              <span className="measure">{progress.streak.current_days}</span> {progress.streak.current_days === 1 ? "day" : "days"}
            </span>
            <span className="block truncate text-2xs text-ink-3">Streak</span>
          </span>
        </span>
      </span>
    </Link>
  );
}

export function ProgressStripSkeleton() {
  return (
    <div aria-busy="true" className="card flex gap-3 p-3.5">
      {[0, 1, 2].map((i) => (
        <span key={i} className="flex flex-1 items-center gap-2">
          <Skeleton className="size-9" />
          <span className="flex flex-1 flex-col gap-1.5">
            <Skeleton className="h-3 w-4/5" />
            <Skeleton className="h-2.5 w-3/5" />
          </span>
        </span>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ exams for you */

/** Thumbnail card for the "Exams for you" carousel. */
export function ExamCardTile({ exam }: { exam: ExamCard }) {
  const subject = exam.subject?.name ?? exam.title;
  return (
    <li className="w-[168px] md:w-auto">
      <Link
        href={examHref(exam)}
        className="card group motion-state flex h-full flex-col gap-2 p-2 no-underline hover:border-line-strong"
      >
        <SubjectThumb name={subject} size="fill" className="aspect-[4/3]" />
        <span className="line-clamp-2 px-1 text-sm leading-snug font-semibold group-hover:underline">{exam.title}</span>
        <span className="mt-auto flex flex-col gap-0.5 px-1 pb-1 text-2xs text-ink-3">
          <span className="font-medium text-primary">{MODE_LABEL[exam.mode]}</span>
          <span className="flex flex-wrap items-center gap-x-2">
            <span className="inline-flex items-center gap-1">
              <ListChecks aria-hidden className="size-3.5" />
              <span className="measure">{exam.item_count}</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <Timer aria-hidden className="size-3.5" />
              {durationLong(exam.duration_seconds)}
            </span>
          </span>
          {!exam.available ? <span className="text-ink-2">{STATUS.locked}</span> : null}
        </span>
      </Link>
    </li>
  );
}

export function TileSkeletons({ n = 3, width = "w-[168px]" }: { n?: number; width?: string }) {
  return (
    <>
      {Array.from({ length: n }, (_, i) => (
        <li key={i} aria-hidden className={cn("card flex flex-col gap-2 p-2 md:w-auto", width)}>
          <Skeleton className="aspect-[4/3] w-full" />
          <Skeleton className="mx-1 h-3.5 w-4/5" />
          <Skeleton className="mx-1 mb-1 h-3 w-1/2" />
        </li>
      ))}
    </>
  );
}

/* ------------------------------------------------------------------ recommended review */

function ReviewAction({ topic, offline }: { topic: string; offline: boolean }) {
  const reasonId = useId();
  if (offline) {
    return (
      <span className="flex flex-col items-start">
        <PillButton tone="soft" disabledReasonId={reasonId} aria-label={`${ACTIONS.review} ${topic}`}>
          {ACTIONS.review}
        </PillButton>
        <span id={reasonId} className="flex items-center gap-1 text-2xs text-ink-2">
          <WifiOff aria-hidden className="size-3.5" />
          {REASONS.needsConnection}
        </span>
      </span>
    );
  }
  return (
    <PillLink href="/exams/review" aria-label={`${ACTIONS.review} ${topic}`}>
      {ACTIONS.review}
    </PillLink>
  );
}

/** A Recommended Review topic as a carousel card. */
export function ReviewTopicTile({ topic, offline }: { topic: ReviewTopic; offline: boolean }) {
  return (
    <li className="card flex w-[232px] flex-col gap-2 p-3 md:w-auto">
      <div className="flex items-center gap-2.5">
        <SubjectThumb name={topic.subject} size="sm" />
        <div className="min-w-0">
          <p className="line-clamp-2 text-sm leading-snug font-semibold">{topic.topic}</p>
          <p className="truncate text-2xs text-ink-2">{topic.subject}</p>
        </div>
      </div>
      <p className="text-xs text-ink-2">
        <span className="measure text-ink">{topic.accuracy_pct}%</span> accuracy · <span className="measure text-ink">{topic.question_count}</span>{" "}
        questions
      </p>
      <div className="-mb-1.5 mt-auto">
        <ReviewAction topic={topic.topic} offline={offline} />
      </div>
    </li>
  );
}

/* ------------------------------------------------------------------ recent exams */

/** A recent attempt: thumbnail, subject, mode and date, score and status, and a small action. */
export function RecentExamRow({ attempt }: { attempt: AttemptSummary }) {
  const status = attemptStatus(attempt);
  const live = attempt.status === "in_progress";
  const when = attempt.submitted_at ?? attempt.started_at;
  const name = attempt.subject ?? attempt.exam_title;
  const score = attempt.score_pct != null && attempt.mode !== "practice" ? pct(attempt.score_pct) : null;
  return (
    <li>
      <ThumbRow
        thumb={<SubjectThumb name={name} />}
        title={
          <Link href={live ? `/attempts/${attempt.id}` : `/attempts/${attempt.id}/results`} className="no-underline hover:underline">
            {name}
          </Link>
        }
        aside={
          live ? (
            <PillLink href={`/attempts/${attempt.id}`} aria-label={`${ACTIONS.resumeExam}: ${name}`}>
              {ACTIONS.resumeExam}
            </PillLink>
          ) : (
            <PillLink href={`/attempts/${attempt.id}/review`} aria-label={`${ACTIONS.review} ${name}, ${shortDate(when)}`}>
              {ACTIONS.review}
            </PillLink>
          )
        }
      >
        <MetaLine>
          {MODE_LABEL[attempt.mode]} · {shortDate(when)}
        </MetaLine>
        <MetaLine className="mt-1">
          <span className="measure text-sm text-ink">
            {score ?? (attempt.mode === "practice" ? `${attempt.total} questions` : ofCount(attempt.answered, attempt.total))}
          </span>
          <StatusTag tone={status.tone}>{status.text}</StatusTag>
        </MetaLine>
      </ThumbRow>
    </li>
  );
}

/* ------------------------------------------------------------------ daily goals */

/** Compact goal rows: icon circle, title, "x of y" with a bar, XP. Unfinished goals link to their activity. */
export function GoalRows({ goals }: { goals: GoalProgress[] }) {
  return (
    <ul className="card divide-y divide-line px-3.5">
      {goals.map((g) => {
        const done = g.completed || g.progress >= g.target;
        const inner = (
          <>
            <span
              aria-hidden
              className={cn(
                "grid size-10 shrink-0 place-items-center [&_svg]:size-5",
                done ? "bg-primary text-primary-ink" : "bg-primary-soft text-primary",
              )}
            >
              {done ? <Trophy /> : <Target />}
            </span>
            <span className="sr-only">{done ? "Completed:" : "Not completed:"}</span>
            <span className="min-w-0 flex-1">
              <span className={cn("block text-sm leading-snug font-semibold", done && "text-ink-2 line-through decoration-1")}>
                {g.title}
              </span>
              {done ? (
                <span className="block text-xs text-ink-2">{STATUS.done}</span>
              ) : (
                <span className="mt-1 flex items-center gap-2">
                  <ProgressBar value={g.progress} max={g.target} size="sm" className="flex-1" />
                  <span className="text-2xs whitespace-nowrap text-ink-2">
                    <span className="measure text-ink">{g.progress}</span> of <span className="measure">{g.target}</span>
                  </span>
                </span>
              )}
            </span>
            {g.xp > 0 ? (
              <span className="measure bg-warning-soft px-2 py-0.5 text-2xs whitespace-nowrap text-warning">
                {done ? `${num(g.xp)} XP earned` : `+${num(g.xp)} XP`}
              </span>
            ) : null}
          </>
        );
        const cls = "flex min-h-[60px] items-center gap-3 py-2.5";
        return (
          <li key={g.id}>
            {!done ? (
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

export function GoalSkeleton() {
  return (
    <div aria-hidden className="card divide-y divide-line px-3.5">
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex min-h-[60px] items-center gap-3 py-2.5">
          <Skeleton className="size-10" />
          <span className="flex flex-1 flex-col gap-1.5">
            <Skeleton className="h-3.5 w-2/3" />
            <Skeleton className="h-1.5 w-full" />
          </span>
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ readiness */

/** Rounded 0–100 track: the estimated band in green, the passing mark as an upright marker. */
export function SoftReadinessTrack({ low, high, passing }: { low: number | null; high: number | null; passing: number }) {
  const hasBand = low != null && high != null;
  const label = hasBand
    ? `Estimated range ${Math.round(low)} to ${Math.round(high)} percent. ${TERMS.passingMark} ${passing} percent.`
    : `No estimate yet. ${TERMS.passingMark} ${passing} percent.`;
  return (
    <div role="img" aria-label={label} className="relative pt-7">
      <div className="relative h-3 bg-surface-2">
        {hasBand ? (
          <span
            className="absolute inset-y-0 bg-primary-fill"
            style={{ left: `${low}%`, width: `${Math.max(3, high - low)}%` }}
          />
        ) : null}
        <span className="absolute -top-1.5 -bottom-1.5 w-1 -translate-x-1/2 bg-ink" style={{ left: `${passing}%` }}>
          <span
            className={cn(
              "absolute -top-6 flex items-baseline gap-1 bg-surface-2 px-2 py-0.5 text-2xs whitespace-nowrap text-ink",
              passing > 55 ? "right-0 translate-x-3" : "left-0 -translate-x-3",
            )}
          >
            {TERMS.passingMark} <span className="measure">{passing}%</span>
          </span>
        </span>
      </div>
      <div aria-hidden className="measure mt-1.5 flex justify-between text-2xs font-normal text-ink-3">
        <span>0</span>
        <span>100</span>
      </div>
    </div>
  );
}

/** Exam Readiness as a soft card body: estimated range (never a single score), locked until Mock Board evidence. */
export function ReadinessBody({ readiness, footnote }: { readiness: Readiness; footnote?: React.ReactNode }) {
  if (readiness.locked || readiness.estimate_low == null || readiness.estimate_high == null) {
    return (
      <>
        <SoftReadinessTrack low={null} high={null} passing={readiness.passing_mark} />
        <EmptyState
          className="mt-1"
          action={
            <Link href="/exams/mock-board" className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-primary no-underline hover:underline">
              Browse Mock Board Exams
              <ChevronRight aria-hidden className="size-4" />
            </Link>
          }
        >
          {readiness.unlock_hint ?? "Take 1 Mock Board Exam to see your estimate. It uses your real results only."}
        </EmptyState>
        {footnote}
      </>
    );
  }
  return (
    <>
      <p className="flex flex-wrap items-baseline gap-2">
        <b className="measure text-2xl leading-none">
          {Math.round(readiness.estimate_low)}–{pct(readiness.estimate_high)}
        </b>
        <span className="text-xs text-ink-3">{TERMS.estimatedRange}</span>
      </p>
      <SoftReadinessTrack low={readiness.estimate_low} high={readiness.estimate_high} passing={readiness.passing_mark} />
      <dl className="mt-3 grid grid-cols-2 gap-2">
        <div className="bg-surface-2 px-3 py-2">
          <dt className="text-2xs text-ink-3">Average score</dt>
          <dd className="measure text-base">{pct(readiness.average_score)}</dd>
          <dd className="text-2xs text-ink-3">last 5 exams</dd>
        </div>
        <div className="bg-surface-2 px-3 py-2">
          <dt className="text-2xs text-ink-3">Change</dt>
          <dd className="measure text-base">{readiness.change_pct == null ? "–" : signedPct(readiness.change_pct)}</dd>
          <dd className="text-2xs text-ink-3">from last week</dd>
        </div>
      </dl>
      <details className="group mt-2">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-sm font-semibold [&::-webkit-details-marker]:hidden">
          <ChevronRight aria-hidden className="motion-state size-4 transition-transform group-open:rotate-90" />
          How it&apos;s calculated
        </summary>
        <div className="flex max-w-[60ch] flex-col gap-2 pb-1 text-sm text-ink-2">
          <p>
            Based on {num(readiness.evidence.exams)} exams and {num(readiness.evidence.answers)} answers in your track. Recent
            Mock Board Exams count most.
          </p>
          <p>{READINESS_DISCLAIMER}</p>
        </div>
      </details>
      {footnote}
    </>
  );
}
