"use client";

import * as React from "react";
import Link from "next/link";
import { useId } from "react";
import { Check, Clock, Download, ListChecks, Timer, WifiOff, type LucideIcon } from "lucide-react";
import type { ExamCard, NextStep } from "@sulong/contracts";
import { ACTIONS, MODE_LABEL, MODE_SLUG, REASONS, TERMS } from "@/shared/content";
import { countdown, durationLong, ofCount } from "@/shared/lib/format";
import { useCountdown } from "@/shared/lib/use-countdown";
import { Button } from "@/shared/ui/button";
import { Skeleton } from "@/shared/ui/skeleton";
import { cn } from "@/shared/lib/utils";
import { BannerClock, BannerResults, BannerStudy } from "@/shared/illustrations/banner-study";

export function examHref(exam: Pick<ExamCard, "id" | "mode">) {
  return `/exams/${MODE_SLUG[exam.mode]}/${exam.id}`;
}

const needsConnection = (mode: ExamCard["mode"]) => mode === "challenge" || mode === "mock_board";

/** White button on the green banner. `text-board` stays #15803d in both themes, so it always reads on white. */
export const boardButtonClass =
  "motion-state inline-flex min-h-11 items-center justify-center gap-2 bg-board-ink px-5 text-[0.9375rem] font-semibold whitespace-nowrap text-board no-underline hover:bg-primary-soft [&_svg]:size-5";
const boardLinkClass =
  "inline-flex min-h-11 items-center px-1 text-sm font-semibold text-board-ink underline underline-offset-[3px] decoration-1 hover:decoration-2";

/** The big green promo banner: tag, title, body on the left; a flat illustration on the right. */
function Banner({
  titleId,
  tag,
  tagIcon: TagIcon,
  title,
  art,
  children,
}: {
  titleId: string;
  tag: string;
  tagIcon?: LucideIcon;
  title: string;
  art: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section
      aria-labelledby={titleId}
      className="relative isolate overflow-hidden bg-board p-5 text-board-ink md:p-6"
    >
      <span aria-hidden className="absolute -top-10 -left-10 -z-10 size-40 bg-board-deep opacity-60" />
      <div aria-hidden className="pointer-events-none absolute -right-3 bottom-2 -z-10 w-[148px] md:right-4 md:w-[200px]">
        {art}
      </div>
      <div className="flex max-w-[64%] flex-col items-start md:max-w-[62%]">
        <span className="mb-2 inline-flex items-center gap-1.5 bg-board-deep px-2.5 py-0.5 text-2xs leading-5 font-medium">
          {TagIcon ? <TagIcon aria-hidden className="size-3.5" /> : null}
          {tag}
        </span>
        <h2 id={titleId} className="mb-1.5 text-xl leading-tight font-semibold tracking-[-0.01em]">
          {title}
        </h2>
        {children}
      </div>
    </section>
  );
}

/** Progress on the banner: a white bar on a deep-green track. */
function BoardBar({ value, max, label }: { value: number; max: number; label: string }) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div
      role="progressbar"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuetext={label}
      aria-label={label}
      className="mt-1.5 mb-3 h-2 w-full overflow-hidden bg-board-deep"
    >
      <div className="h-full bg-board-ink" style={{ width: `${pct}%` }} />
    </div>
  );
}

const actionsCls = "mt-3 flex flex-wrap items-center gap-x-3 gap-y-1";

/** The single primary action on Overview. Variants: recommended, first-visit, in-progress, expired, offline-blocked. */
export function NextStepCard({ step, offline, receivedAt }: { step: NextStep; offline: boolean; receivedAt?: number }) {
  const titleId = useId();
  const reasonId = useId();
  const remaining = useCountdown(step.attempt?.server_now, step.attempt?.deadline_at, receivedAt);

  if (step.kind === "resume" && step.attempt) {
    const a = step.attempt;
    return (
      <Banner titleId={titleId} tag={TERMS.examInProgress} tagIcon={Clock} title={a.exam_title} art={<BannerClock />}>
        {remaining != null ? (
          <p className="flex items-baseline gap-2">
            <b className="measure text-2xl">{countdown(remaining)}</b>
            <span className="text-xs">time left</span>
          </p>
        ) : null}
        <p className="text-sm">
          <span className="measure">{a.answered}</span> of <span className="measure">{a.total}</span> answered
        </p>
        <BoardBar value={a.answered} max={a.total} label={`${ofCount(a.answered, a.total)} answered`} />
        <p className="flex items-start gap-1.5 text-xs">
          <Check aria-hidden className="mt-0.5 size-3.5 shrink-0" />
          {step.reason || "Your answers are saved. The timer keeps running while you're away."}
        </p>
        <div className={actionsCls}>
          <Link href={`/attempts/${a.id}`} className={boardButtonClass}>
            {ACTIONS.resumeExam}
          </Link>
        </div>
      </Banner>
    );
  }

  if (step.kind === "expired" && step.attempt) {
    const a = step.attempt;
    return (
      <Banner titleId={titleId} tag={TERMS.timesUp} tagIcon={Clock} title={a.exam_title} art={<BannerResults />}>
        <p className="text-sm">
          {TERMS.timesUp}. Your exam was submitted. {ofCount(a.answered, a.total)} answered.
        </p>
        <div className={actionsCls}>
          <Link href={`/attempts/${a.id}/results`} className={boardButtonClass}>
            {ACTIONS.viewResults}
          </Link>
        </div>
      </Banner>
    );
  }

  const exam = step.exam;
  if (!exam) return null;
  const blocked = offline && needsConnection(exam.mode);
  return (
    <Banner titleId={titleId} tag={MODE_LABEL[exam.mode]} title={exam.title} art={<BannerStudy />}>
      <p className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs">
        <span className="inline-flex items-center gap-1">
          <ListChecks aria-hidden className="size-3.5" />
          <span className="measure">{exam.item_count}</span> {exam.mode === "practice" ? "questions" : "items"}
        </span>
        <span className="inline-flex items-center gap-1">
          <Timer aria-hidden className="size-3.5" />
          {durationLong(exam.duration_seconds)}
        </span>
      </p>
      {step.reason ? <p className="mt-1.5 text-sm">{step.reason}</p> : null}
      {blocked ? (
        <>
          <p id={reasonId} className="mt-2 flex items-center gap-1.5 text-xs">
            <WifiOff aria-hidden className="size-4" />
            {REASONS.challengesOffline}
          </p>
          <div className={actionsCls}>
            <Link href="/exams/offline" className={boardButtonClass}>
              <Download aria-hidden />
              {ACTIONS.practiceOffline}
            </Link>
            <Button variant="secondary" disabledReasonId={reasonId}>
              {ACTIONS.startExam}
            </Button>
          </div>
        </>
      ) : !exam.available ? (
        <>
          <p id={reasonId} className="mt-2 text-xs">
            {exam.unavailable_reason}
          </p>
          <div className={actionsCls}>
            <Button variant="secondary" disabledReasonId={reasonId}>
              {ACTIONS.startExam}
            </Button>
            <Link href="/exams" className={boardLinkClass}>
              {ACTIONS.chooseAnother}
            </Link>
          </div>
        </>
      ) : (
        <div className={actionsCls}>
          <Link href={examHref(exam)} className={boardButtonClass}>
            {ACTIONS.startExam}
          </Link>
          <Link href="/exams" className={boardLinkClass}>
            {ACTIONS.chooseAnother}
          </Link>
        </div>
      )}
    </Banner>
  );
}

export function NextStepSkeleton({ className }: { className?: string }) {
  return (
    <section
      aria-busy="true"
      aria-label="Next exam"
      className={cn("bg-board p-5 md:p-6", className)}
    >
      <Skeleton className="h-5 w-20 bg-board-deep" />
      <Skeleton className="mt-3 mb-2.5 h-6 w-3/5 bg-board-deep" />
      <Skeleton className="mb-5 h-3.5 w-2/5 bg-board-deep" />
      <Skeleton className="h-11 w-36 bg-board-deep" />
    </section>
  );
}
