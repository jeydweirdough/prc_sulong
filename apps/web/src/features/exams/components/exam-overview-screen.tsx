"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { MessageSquareText, Medal, RotateCcw, Timer, ListChecks, Wifi, WifiOff, type LucideIcon } from "lucide-react";
import { useStartExam } from "@/features/examination/api/attempts";
import { ACTIONS, ERRORS, FEEDBACK_LABEL, LEARNER_DISCLOSURE, MESSAGES, MODE_LABEL, REASONS, TERMS } from "@/shared/content";
import { isApiError } from "@/shared/lib/api";
import { useOnline } from "@/shared/lib/connectivity";
import { durationLong } from "@/shared/lib/format";
import { SubjectThumb } from "@/shared/illustrations/subject-thumb";
import { BannerMode } from "@/shared/illustrations/banner-modes";
import { Button } from "@/shared/ui/button";
import { CollapsibleSection, Details } from "@/shared/ui/disclosure";
import { FormError } from "@/shared/ui/field";
import { Skeleton } from "@/shared/ui/skeleton";
import { ErrorState } from "@/shared/ui/states";
import { useExam } from "../api/exams";
import { attemptsLine } from "./exam-facts";
import { needsConnection } from "./subject-selection-screen";

const wrapCls =
  "mx-auto flex w-full max-w-[640px] flex-col gap-5 px-4 pt-4 pb-6 md:max-w-[720px] md:px-6 md:pt-6 md:pb-8 xl:max-w-[760px] xl:px-8 xl:pt-8";

/**
 * B04 Exam Overview. Three headline facts and the Start bar are always visible; the remaining facts sit
 * behind "More details" and the rules in a card (open for Mock Board Exams, where they matter most).
 * Every rule shown comes from the API; nothing here is a hardcoded exam rule.
 */
export function ExamOverviewScreen({ examId }: { examId: string }) {
  const router = useRouter();
  const online = useOnline();
  const reasonId = useId();
  const { data: exam, isPending, isError, error, refetch, isRefetching } = useExam(examId);
  const start = useStartExam();
  const [startError, setStartError] = useState<string | null>(null);

  if (isPending) {
    return (
      <div className={wrapCls}>
        <div aria-busy="true" className="flex flex-col gap-4">
          <div className="card flex flex-col gap-3 p-3">
            <Skeleton className="aspect-[16/7] w-full" />
            <Skeleton className="h-5 w-24" />
            <Skeleton className="h-7 w-3/4" />
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-20" />
            ))}
          </div>
          <Skeleton className="h-40" />
          <Skeleton className="h-12 w-full md:w-56" />
        </div>
      </div>
    );
  }
  if (isError && !exam) {
    return (
      <div className={wrapCls}>
        <h1 className="text-xl font-semibold">{TERMS.examOverview}</h1>
        <div className="card p-4">
          <ErrorState
            message={isApiError(error) && error.code === "not_found" ? "We couldn't find this exam." : ERRORS.exams}
            error={error}
            onRetry={() => void refetch()}
            retrying={isRefetching}
          />
        </div>
      </div>
    );
  }

  const isMock = exam.mode === "mock_board";
  const timed = needsConnection(exam.mode);
  const blocked = !online && timed ? REASONS.needsConnection : !exam.available ? (exam.unavailable_reason ?? "Not available right now") : null;
  const attempts = attemptsLine(exam);

  /** The three headline facts sit in a row of tiles; the rest follow as a list. */
  const headline: { icon: LucideIcon; label: string; value: string; measured?: boolean }[] = [
    { icon: ListChecks, label: "Items", value: `${exam.item_count}`, measured: true },
    { icon: Timer, label: "Time", value: durationLong(exam.duration_seconds) },
    { icon: MessageSquareText, label: "Feedback", value: FEEDBACK_LABEL[exam.feedback] },
  ];
  const more: { icon: LucideIcon; label: string; value: string }[] = [
    { icon: RotateCcw, label: "Attempts", value: attempts ?? "Unlimited" },
    {
      icon: Wifi,
      label: "Connection",
      value: timed ? "Needed to start. Answers save offline if it drops." : exam.downloadable ? "Works offline once downloaded" : "Needed to start",
    },
    { icon: Medal, label: "XP", value: exam.xp_hint },
  ];

  const onStart = () => {
    setStartError(null);
    start.mutate(exam.id, {
      onSuccess: (attempt) => router.push(`/attempts/${attempt.id}`),
      onError: (e) => {
        if (isApiError(e) && (e.code === "exam_unavailable" || e.code === "conflict")) setStartError(e.message);
        else if (isApiError(e) && e.isNetwork) setStartError(ERRORS.network);
        else setStartError(isApiError(e) ? e.message : ERRORS.generic);
      },
    });
  };

  const subject = exam.subject?.name ?? exam.title;

  return (
    <div className={wrapCls}>
      {/* Hero card: a large subject tile with the mode art, then the title. */}
      <div className="card overflow-hidden p-2.5">
        <div className="relative">
          <SubjectThumb name={subject} size="fill" className="aspect-[16/7] md:aspect-[16/6]" />
          <BannerMode mode={exam.mode} className="absolute right-3 bottom-3 size-16 ring-2 ring-surface" />
        </div>
        <div className="flex flex-col gap-1 px-1.5 pt-3 pb-1.5">
          <span className="self-start bg-primary-soft px-2.5 py-0.5 text-2xs leading-5 font-medium text-primary">
            {MODE_LABEL[exam.mode]}
          </span>
          <h1 className="text-xl leading-tight font-semibold tracking-[-0.01em] xl:text-2xl">{exam.title}</h1>
          {exam.subject ? <p className="text-sm text-ink-3">{exam.subject.name}</p> : null}
          <p className="text-sm text-ink-2">{MESSAGES.examOverview}</p>
          {isMock ? <p className="text-sm text-ink-2">{MESSAGES.mockBoard}</p> : null}
        </div>
      </div>

      <section aria-labelledby="facts-h">
        <h2 id="facts-h" className="sr-only">
          At a glance
        </h2>
        <dl className="grid grid-cols-3 gap-2.5">
          {headline.map(({ icon: Icon, label, value, measured }) => (
            <div key={label} className="card flex flex-col items-center gap-1 px-2 py-3 text-center">
              <dt className="flex flex-col items-center gap-1 text-2xs text-ink-3">
                <span aria-hidden className="grid size-9 place-items-center bg-primary-soft text-primary">
                  <Icon className="size-[18px]" />
                </span>
                {label}
              </dt>
              <dd className={measured ? "measure text-base leading-tight" : "text-sm leading-tight font-semibold"}>{value}</dd>
            </div>
          ))}
        </dl>
        <Details label={LEARNER_DISCLOSURE.moreDetails} openLabel={LEARNER_DISCLOSURE.lessDetails} className="mt-2">
          <dl className="card divide-y divide-line px-3.5">
            {more.map(({ icon: Icon, label, value }) => (
              <div key={label} className="flex min-h-12 items-center gap-3 py-2.5">
                <dt className="flex w-28 shrink-0 items-center gap-3 text-sm text-ink-3">
                  <Icon aria-hidden className="size-[18px] shrink-0" />
                  {label}
                </dt>
                <dd className="min-w-0 flex-1 text-sm font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
        </Details>
      </section>

      <CollapsibleSection
        title={LEARNER_DISCLOSURE.examRules}
        summary={LEARNER_DISCLOSURE.rulesSummary(exam.rules.length)}
        defaultOpen={isMock}
      >
        {exam.rules.length ? (
          <ol className="flex flex-col gap-2.5">
            {exam.rules.map((r, i) => (
              <li key={r} className="flex items-start gap-3 text-[0.9375rem]">
                <span aria-hidden className="measure grid size-6 shrink-0 place-items-center bg-surface-2 text-xs text-ink-2">
                  {i + 1}
                </span>
                {r}
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-sm text-ink-2">This exam has no extra rules.</p>
        )}
        {exam.weighting_note ? <p className="mt-3 text-sm text-ink-2">{exam.weighting_note}</p> : null}
      </CollapsibleSection>

      {/* Sticky start bar: sits above the bottom navigation on phones, at the viewport bottom from md. */}
      <div className="sticky bottom-[calc(68px+env(safe-area-inset-bottom))] z-20 -mx-4 mt-auto flex flex-col gap-2 border-t border-line bg-surface/95 px-4 pt-3 pb-3 backdrop-blur md:bottom-0 md:-mx-6 md:px-6 xl:mx-0 xl:border-x xl:px-5">
        <p className="text-sm font-semibold">{MESSAGES.examinationStart}</p>
        <FormError message={startError} />
        {blocked ? (
          <p id={reasonId} className="flex items-center gap-1.5 text-xs text-ink-2">
            {!online && timed ? <WifiOff aria-hidden className="size-4" /> : null}
            {blocked}
          </p>
        ) : null}
        <Button
          variant="primary"
          size="lg"
          className="w-full md:w-64"
          loading={start.isPending}
          disabledReasonId={blocked ? reasonId : undefined}
          onClick={onStart}
        >
          {ACTIONS.startExam}
        </Button>
        {timed ? (
          <p className="text-xs text-ink-2">The timer starts when you tap {ACTIONS.startExam} and keeps running if you leave.</p>
        ) : null}
      </div>
    </div>
  );
}
