"use client";

import Link from "next/link";
import { useId } from "react";
import { AlertCircle, ListChecks, Timer, WifiOff } from "lucide-react";
import type { ExamCard, ExamMode } from "@sulong/contracts";
import { ERRORS, MESSAGES, MODE_LABEL, MODE_SLUG, REASONS, TERMS } from "@/shared/content";
import { useOnline } from "@/shared/lib/connectivity";
import { durationLong } from "@/shared/lib/format";
import { BannerMode } from "@/shared/illustrations/banner-modes";
import { SubjectThumb } from "@/shared/illustrations/subject-thumb";
import { EmptyState, ErrorState } from "@/shared/ui/states";
import { useExams } from "../api/exams";
import { attemptsLine } from "./exam-facts";
import { MetaLine, PillButton, PillLink, RowSkeletons, SectionHead, ThumbRow } from "@/shared/ui/kit";

export function needsConnection(mode: ExamMode) {
  return mode === "challenge" || mode === "mock_board";
}

function ExamRow({ exam, online }: { exam: ExamCard; online: boolean }) {
  const reasonId = useId();
  const offlineBlocked = !online && needsConnection(exam.mode);
  const why = offlineBlocked ? REASONS.needsConnection : !exam.available ? (exam.unavailable_reason ?? "Not available right now") : null;
  const attempts = attemptsLine(exam);
  const href = `/exams/${MODE_SLUG[exam.mode]}/${exam.id}`;
  const name = exam.subject?.name ?? exam.title;
  return (
    <li>
      <ThumbRow
        muted={Boolean(why)}
        thumb={<SubjectThumb name={name} className={why ? "opacity-60 grayscale" : undefined} />}
        title={
          why ? (
            name
          ) : (
            <Link href={href} className="no-underline hover:underline">
              {name}
            </Link>
          )
        }
        aside={
          why ? (
            <PillButton disabledReasonId={reasonId} aria-label={`Start ${name}`}>
              Start
            </PillButton>
          ) : (
            <PillLink href={href} aria-label={`Start ${name}: ${exam.title}`}>
              Start
            </PillLink>
          )
        }
      >
        <MetaLine className={why ? "text-ink-3" : undefined}>{exam.title}</MetaLine>
        <MetaLine className={why ? "text-ink-3" : undefined}>
          <span className="inline-flex items-center gap-1">
            <ListChecks aria-hidden />
            <span className="measure">{exam.item_count}</span> items
          </span>
          <span className="inline-flex items-center gap-1">
            <Timer aria-hidden />
            {durationLong(exam.duration_seconds)}
          </span>
        </MetaLine>
        {attempts && !why ? <MetaLine className="tnum font-semibold text-primary">{attempts}</MetaLine> : null}
        {why ? (
          <MetaLine className="text-ink-2">
            <span id={reasonId} className="inline-flex items-center gap-1">
              {offlineBlocked ? <WifiOff aria-hidden /> : <AlertCircle aria-hidden />}
              {why}
            </span>
          </MetaLine>
        ) : null}
      </ThumbRow>
    </li>
  );
}

/** B03 Subject Selection for Challenge and Mock Board Exam. */
export function SubjectSelectionScreen({ mode }: { mode: ExamMode }) {
  const online = useOnline();
  const { data, isPending, isError, error, refetch, isRefetching } = useExams(mode);
  const isMock = mode === "mock_board";
  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-5 px-4 pt-4 pb-6 md:max-w-[720px] md:px-6 md:pt-6 md:pb-8 xl:max-w-[760px] xl:px-8 xl:pt-8">
      <div className="flex items-center gap-4">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl leading-tight font-semibold tracking-[-0.01em] xl:text-2xl">{MODE_LABEL[mode]}</h1>
          <p className="text-sm text-ink-2">{isMock ? MESSAGES.mockBoard : `${TERMS.subjectSelection}. Choose a subject to see its rules.`}</p>
        </div>
        <BannerMode mode={mode} className="size-16 shrink-0" />
      </div>
      {!online ? (
        <p className="flex items-center gap-1.5 bg-warning-soft px-3 py-2 text-sm text-warning">
          <WifiOff aria-hidden className="size-4" />
          {isMock ? "Mock Board Exams need a connection." : REASONS.challengesOffline}
        </p>
      ) : null}
      <section aria-labelledby="subjects-h" aria-busy={isPending || undefined}>
        <SectionHead id="subjects-h" title={isMock ? "Exam parts" : "Subjects"} />
        {isPending ? (
          <RowSkeletons />
        ) : isError && !data ? (
          <div className="card p-4">
            <ErrorState message={ERRORS.exams} error={error} onRetry={() => void refetch()} retrying={isRefetching} />
          </div>
        ) : data.length === 0 ? (
          <EmptyState className="card px-4 py-3">
            No {MODE_LABEL[mode]} sets for your track yet. New sets appear here when they are published.
          </EmptyState>
        ) : (
          <ul className="flex flex-col gap-2.5">
            {data.map((e) => (
              <ExamRow key={e.id} exam={e} online={online} />
            ))}
          </ul>
        )}
      </section>
      {isMock ? (
        <p className="text-center text-xs text-balance text-ink-3">
          Mock Board Exams follow the PRC weighting for your track. Scores are practice results, not LET results.
        </p>
      ) : null}
    </div>
  );
}
