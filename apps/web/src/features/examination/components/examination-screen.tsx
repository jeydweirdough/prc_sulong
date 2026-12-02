"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  CloudOff,
  Flag,
  LayoutGrid,
  Lightbulb,
  Loader2,
  LogOut,
  MoreVertical,
  Send,
  TimerOff,
  X,
} from "lucide-react";
import type { AttemptResult } from "@sulong/contracts";
import { ACTIONS, ERRORS, SAVE_STATUS, TERMS } from "@/shared/content";
import { newOpId, isApiError } from "@/shared/lib/api";
import { qk } from "@/shared/lib/query";
import { useCountdown } from "@/shared/lib/use-countdown";
import { cn } from "@/shared/lib/utils";
import { Button, buttonVariants } from "@/shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/shared/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/shared/ui/dropdown-menu";
import { Sheet, SheetContent, SheetTitle } from "@/shared/ui/sheet";
import { Loader } from "@/shared/ui/loader";
import { Mark } from "@/shared/ui/mark";
import { ErrorState } from "@/shared/ui/states";
import { submitAttempt } from "../api/attempts";
import { saveStateOf, useExamStore } from "../hooks/exam-store";
import { useExamSession } from "../hooks/use-exam-session";
import { ChoiceList } from "./choice-list";
import { ExamTimer } from "./exam-timer";
import {
  ExamProgress,
  QuestionNavigator,
  navCounts,
} from "./question-navigator";

function SaveStatus() {
  const state = useExamStore((s) => saveStateOf(s));
  const map = {
    saved: { icon: Check, text: SAVE_STATUS.saved },
    saving: { icon: Loader2, text: SAVE_STATUS.saving },
    offline: { icon: CloudOff, text: SAVE_STATUS.offline },
    failed: { icon: X, text: SAVE_STATUS.failed },
  }[state];
  const Icon = map.icon;
  return (
    <span
      role="status"
      aria-live="polite"
      className="flex items-center gap-1 text-xs whitespace-nowrap text-board-ink/80"
    >
      <Icon
        aria-hidden
        className={cn(
          "size-3.5",
          state === "saving" && "animate-spin motion-reduce:animate-none",
        )}
      />
      {map.text}
    </span>
  );
}

/** Time's Up: the server has submitted (or will submit at the deadline). Routes to results. */
function TimesUp({ attemptId }: { attemptId: string }) {
  const router = useRouter();
  const qc = useQueryClient();
  React.useEffect(() => {
    void qc.invalidateQueries({ queryKey: qk.overview });
    const t = setTimeout(
      () => router.replace(`/attempts/${attemptId}/results`),
      4000,
    );
    return () => clearTimeout(t);
  }, [attemptId, qc, router]);
  return (
    <main
      id="main"
      className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 px-5 text-center"
    >
      <span
        aria-hidden
        className="grid size-20 place-items-center border border-warning-fill bg-warning-soft text-warning"
      >
        <TimerOff className="size-9" />
      </span>
      <p className="label">Pens down</p>
      <h1 className="text-3xl font-bold">{TERMS.timesUp}</h1>
      <p className="text-ink-2">
        Your exam was submitted when time ran out. Your saved answers count.
      </p>
      <Link
        href={`/attempts/${attemptId}/results`}
        className={cn(
          buttonVariants({ variant: "primary", size: "lg" }),
          "w-full",
        )}
      >
        {ACTIONS.viewResults}
      </Link>
    </main>
  );
}

/**
 * B05 Examination in the focus shell: no app navigation. One question at a time,
 * server-derived timer, auto-save with op_id and offline queue, B06 navigator
 * (bottom sheet on mobile, side panel on desktop) and B07 submission dialog.
 */
export function ExaminationScreen({ attemptId }: { attemptId: string }) {
  const router = useRouter();
  const qc = useQueryClient();
  const { query, answer, toggleMark, goTo, goToResults } =
    useExamSession(attemptId);
  const env = query.data;
  const attempt = env?.attempt;
  const position = useExamStore((s) => s.position);
  const navOpen = useExamStore((s) => s.navOpen);
  const submitOpen = useExamStore((s) => s.submitOpen);
  const exitOpen = useExamStore((s) => s.exitOpen);
  const timesUp = useExamStore((s) => s.timesUp);
  const queued = useExamStore((s) => s.queued);
  const { setNavOpen, setSubmitOpen, setExitOpen, setTimesUp } =
    useExamStore.getState();
  const remaining = useCountdown(
    attempt?.server_now,
    attempt?.deadline_at,
    env?.receivedAt,
  );
  const [submitting, setSubmitting] = React.useState(false);
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const submitOp = React.useRef<string | null>(null);
  const stemId = React.useId();

  const closed = attempt && attempt.status !== "in_progress";
  React.useEffect(() => {
    if (remaining === 0 && attempt?.status === "in_progress") setTimesUp();
  }, [remaining, attempt?.status, setTimesUp]);
  React.useEffect(() => {
    if (attempt?.status === "expired") setTimesUp();
    else if (attempt?.status === "submitted") goToResults();
  }, [attempt?.status, goToResults, setTimesUp]);

  const item =
    attempt?.items.find((i) => i.position === position) ?? attempt?.items[0];

  // Keyboard: letters A–D select, handled at page level when focus is not in a field.
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        !item ||
        navOpen ||
        submitOpen ||
        exitOpen ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey
      )
        return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      const k = e.key.toUpperCase();
      const choice = item.choices.find((c) => c.key.toUpperCase() === k);
      if (choice && !(attempt?.feedback === "immediate" && item.feedback)) {
        e.preventDefault();
        answer(item.position, choice.key);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [item, navOpen, submitOpen, exitOpen, answer, attempt?.feedback]);

  if (timesUp) return <TimesUp attemptId={attemptId} />;

  if (query.isPending) {
    return (
      <main id="main" aria-busy="true">
        <Loader context="exam" fullScreen />
      </main>
    );
  }
  if (!attempt || !item) {
    return (
      <main id="main" className="mx-auto max-w-md p-6">
        <h1 className="mb-3 text-xl font-bold">{TERMS.examination}</h1>
        <ErrorState
          message="We couldn't load your exam. Your saved answers are safe."
          error={query.error}
          onRetry={() => void query.refetch()}
          retrying={query.isRefetching}
        />
      </main>
    );
  }

  const total = attempt.items.length;
  const counts = navCounts(attempt.items);
  const showFeedback = attempt.feedback === "immediate" && item.feedback;
  const locked = Boolean(closed) || Boolean(showFeedback);

  const doSubmit = async () => {
    setSubmitting(true);
    setSubmitError(null);
    submitOp.current ??= newOpId();
    try {
      const result = await submitAttempt(attemptId, submitOp.current);
      qc.setQueryData<AttemptResult>(qk.results(attemptId), result);
      void qc.invalidateQueries({ queryKey: ["me"] });
      setSubmitOpen(false);
      router.replace(`/attempts/${attemptId}/results`);
    } catch (e) {
      if (isApiError(e) && e.code === "attempt_closed") return goToResults();
      setSubmitError(
        isApiError(e) && e.isNetwork
          ? "Submitting needs a connection. Your answers are saved."
          : ERRORS.generic,
      );
    } finally {
      setSubmitting(false);
    }
  };

  const navigator = (
    <QuestionNavigator
      items={attempt.items}
      current={item.position}
      onSelect={(p) => {
        goTo(p);
        setNavOpen(false);
      }}
    />
  );

  return (
    <div className="flex min-h-dvh flex-col bg-bg">
      <header className="sticky top-0 z-30">
        <div className="stitched bg-board text-board-ink">
          <div className="mx-auto flex min-h-14 max-w-[1160px] items-center gap-1.5 py-1.5 pr-1 pl-4 md:px-4">
            <div className="min-w-0 flex-1">
              <p className="truncate font-label text-[0.9375rem] leading-tight font-bold">
                {attempt.exam_title}
              </p>
              <SaveStatus />
            </div>
            <ExamTimer remainingMs={remaining} />
            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label="More actions"
                className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-white/10 data-[state=open]:bg-white/15"
              >
                <MoreVertical aria-hidden className="size-5" />
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuItem onSelect={() => setNavOpen(true)}>
                  <LayoutGrid aria-hidden />
                  All questions
                  <span className="measure ml-auto text-xs text-ink-3">
                    {counts.answered}/{total}
                  </span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  disabled={Boolean(closed)}
                  onSelect={() => setSubmitOpen(true)}
                >
                  <Send aria-hidden />
                  {ACTIONS.submit} exam
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  tone="danger"
                  onSelect={() => setExitOpen(true)}
                >
                  <LogOut aria-hidden className="rotate-180" />
                  {ACTIONS.exit} exam
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
        <div className="xl:hidden">
          <ExamProgress items={attempt.items} />
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-[1160px] flex-1 gap-6 xl:px-6">
        <main
          id="main"
          className="mx-auto flex w-full max-w-[760px] flex-1 flex-col md:px-6 md:pt-5"
        >
          <article className="margin-leaf ruled bg-surface pt-3 pr-4 pb-2 md:border md:border-b-0 md:border-line md:pr-6">
            <span
              aria-hidden
              className="measure absolute top-3 left-0 w-[var(--margin-w)] text-center text-[1.0625rem] leading-[var(--rule-pitch)] text-ink-3"
            >
              {item.position}
            </span>
            <div className="flex min-h-[var(--rule-pitch)] flex-wrap items-center gap-x-2 gap-y-1">
              <h1 className="measure text-sm text-ink-3">
                Question {item.position} of {total}
              </h1>
              {item.marked ? (
                <span className="inline-flex items-center gap-1 border border-warning-fill bg-warning-soft px-1.5 font-label text-2xs leading-5 font-bold text-warning">
                  <Flag aria-hidden className="size-3 fill-current" />{" "}
                  {ACTIONS.marked}
                </span>
              ) : null}
            </div>

            <p
              id={stemId}
              className="mt-[var(--rule-pitch)] mb-[var(--rule-pitch)] text-lg leading-[var(--rule-pitch)] font-semibold"
            >
              {item.stem}
            </p>

            <div className="bg-surface leading-normal">
              <ChoiceList
                key={item.position}
                choices={item.choices}
                selected={item.selected_key}
                onSelect={(k) => answer(item.position, k)}
                labelledBy={stemId}
                feedback={showFeedback ? item.feedback : null}
                locked={locked}
              />
            </div>

            {attempt.hints_enabled && item.hint && !showFeedback ? (
              <details className="group mt-[var(--rule-pitch)] border-y border-line bg-surface leading-normal">
                <summary className="flex min-h-11 cursor-pointer items-center gap-2 font-label text-2xs font-bold text-ink-3 marker:content-none">
                  <Lightbulb
                    aria-hidden
                    className="size-4"
                    strokeWidth={1.75}
                  />{" "}
                  Hint
                  <span className="ml-auto font-sans text-xs font-normal tracking-normal normal-case group-open:hidden">
                    Tap to show
                  </span>
                </summary>
                <p className="pb-3 text-sm text-ink-2">{item.hint}</p>
              </details>
            ) : null}

            {showFeedback && item.feedback ? (
              <section
                aria-live="polite"
                className={cn(
                  "mt-[var(--rule-pitch)] border border-l-[3px] border-line bg-surface p-3.5 leading-normal",
                  item.feedback.is_correct
                    ? "border-l-success-fill"
                    : "border-l-danger",
                )}
              >
                <h2
                  className={cn(
                    "mb-1 flex items-center gap-2 font-bold",
                    item.feedback.is_correct
                      ? "text-success"
                      : "text-danger-deep",
                  )}
                >
                  <Mark kind={item.feedback.is_correct ? "tick" : "cross"} />
                  {item.feedback.is_correct
                    ? "Correct"
                    : `Not quite. The answer is ${item.feedback.correct_key}.`}
                </h2>
                <p className="text-sm text-ink-2">
                  {item.feedback.explanation}
                </p>
              </section>
            ) : null}

            <div className="mt-[var(--rule-pitch)] flex flex-wrap items-center gap-3 leading-normal">
              <Button
                variant="secondary"
                aria-pressed={item.marked}
                disabled={Boolean(closed)}
                onClick={() => toggleMark(item.position)}
                className={cn(
                  item.marked &&
                    "border-warning-fill bg-warning-soft text-warning hover:bg-warning-soft",
                )}
              >
                <Flag
                  aria-hidden
                  className={cn("size-4", item.marked && "fill-current")}
                />
                {item.marked ? ACTIONS.marked : ACTIONS.markForReview}
              </Button>
              {queued > 0 ? (
                <p className="text-xs text-ink-2">
                  {queued} {queued === 1 ? "answer is" : "answers are"} saved on
                  this device and will sync when you reconnect.
                </p>
              ) : null}
            </div>
          </article>

          <nav
            aria-label="Question actions"
            className="flex-1 bg-surface pb-[env(safe-area-inset-bottom)] md:flex-none md:border md:border-t-0 md:border-line"
          >
            <div className="flex items-center justify-between gap-2 px-4 pt-2 pb-6 md:px-6">
              <Button
                size="lg"
                variant="secondary"
                className="px-3"
                disabled={item.position <= 1}
                onClick={() => goTo(item.position - 1)}
                aria-label={ACTIONS.previous}
              >
                <ChevronLeft aria-hidden />
                <span className="max-sm:hidden">{ACTIONS.previous}</span>
              </Button>
              {item.position < total ? (
                <Button
                  size="lg"
                  variant="primary"
                  className="min-w-[132px]"
                  onClick={() => goTo(item.position + 1)}
                >
                  {ACTIONS.next}
                  <ChevronRight aria-hidden />
                </Button>
              ) : (
                <Button
                  size="lg"
                  variant="primary"
                  className="min-w-[132px]"
                  onClick={() => setSubmitOpen(true)}
                  disabled={Boolean(closed)}
                >
                  {ACTIONS.submit}
                </Button>
              )}
            </div>
          </nav>
        </main>

        <aside
          aria-label="Question navigator"
          className="sticky top-14 hidden h-[calc(100dvh-3.5rem)] w-[300px] shrink-0 overflow-y-auto border-l border-line py-5 pl-5 xl:block"
        >
          <h2 className="label mb-3">Questions</h2>
          {navigator}
        </aside>
      </div>

      <Sheet open={navOpen} onOpenChange={setNavOpen}>
        <SheetContent aria-describedby={undefined} className="xl:hidden">
          <SheetTitle>Questions</SheetTitle>
          <div className="overflow-y-auto">{navigator}</div>
        </SheetContent>
      </Sheet>

      <Dialog
        open={submitOpen}
        onOpenChange={(o) => !submitting && setSubmitOpen(o)}
      >
        <DialogContent>
          <DialogTitle>Submit your exam?</DialogTitle>
          <DialogDescription>
            You can&apos;t change your answers after you submit.
          </DialogDescription>
          <dl className="grid grid-cols-3 border border-line text-center">
            {[
              ["Answered", counts.answered],
              ["Unanswered", counts.unanswered],
              ["Marked", counts.marked],
            ].map(([k, v]) => (
              <div
                key={k}
                className="border-l border-line p-2.5 first:border-l-0"
              >
                <dt className="label">{k}</dt>
                <dd className="measure text-2xl">{v}</dd>
              </div>
            ))}
          </dl>
          {counts.unanswered > 0 ? (
            <p className="border-l-[3px] border-l-warning-fill bg-warning-soft px-3 py-2 text-sm text-warning">
              {counts.unanswered} unanswered{" "}
              {counts.unanswered === 1 ? "question counts" : "questions count"}{" "}
              as incorrect.
            </p>
          ) : null}
          {submitError ? (
            <p role="alert" className="text-sm font-semibold text-danger">
              {submitError}
            </p>
          ) : null}
          <DialogFooter>
            <Button
              size="lg"
              onClick={() => setSubmitOpen(false)}
              disabled={submitting}
            >
              Keep Answering
            </Button>
            <Button
              size="lg"
              variant="primary"
              loading={submitting}
              onClick={doSubmit}
            >
              {ACTIONS.submit}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={exitOpen} onOpenChange={setExitOpen}>
        <DialogContent>
          <DialogTitle>Exit the exam?</DialogTitle>
          <DialogDescription>
            Your answers are saved.
            {attempt.deadline_at
              ? " The timer keeps running while you're away."
              : " You can resume any time."}
          </DialogDescription>
          <DialogFooter>
            <Button size="lg" onClick={() => setExitOpen(false)}>
              Stay
            </Button>
            <Link
              href="/home"
              className={buttonVariants({ variant: "primary", size: "lg" })}
            >
              {ACTIONS.exit}
            </Link>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
