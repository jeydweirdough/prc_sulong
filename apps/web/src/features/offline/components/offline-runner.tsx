"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Check, ChevronLeft, ChevronRight, CloudOff, LogOut, MoreVertical } from "lucide-react";
import { Mark } from "@/shared/ui/mark";
import { ACTIONS, STATUS, TERMS } from "@/shared/content";
import { getDB, type OfflineSession, type StoredPracticeSet } from "@/shared/lib/offline/db";
import { startOfflineSession, syncOfflineSessions, xpTotal } from "@/shared/lib/offline/practice";
import { useConnectivity } from "@/shared/lib/connectivity";
import { num } from "@/shared/lib/format";
import { cn } from "@/shared/lib/utils";
import { Button, buttonVariants } from "@/shared/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/shared/ui/dropdown-menu";
import { ProgressBar } from "@/shared/ui/progress-bar";
import { Skeleton } from "@/shared/ui/skeleton";
import { StatusTag } from "@/shared/ui/status-tag";
import { EmptyState } from "@/shared/ui/states";
import { ChoiceList } from "@/features/examination/components/choice-list";
import { useLive } from "../hooks/use-offline-library";

/**
 * Offline practice runner. Scores locally for immediate feedback only. On finish the
 * session is marked "waiting" and synced to /practice/sync with its fixed op_id; XP is
 * shown only after the server confirms.
 */
export function OfflineRunner({ examId }: { examId: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const online = useConnectivity((s) => s.online);
  const [sessionId, setSessionId] = React.useState<string | null>(params.get("session"));
  const [chosenIndex, setIndex] = React.useState<number | null>(null);
  const stemId = React.useId();

  const set = useLive<StoredPracticeSet | null>(async () => (await getDB().practiceSets.get(examId)) ?? null, [examId]);
  const session = useLive<OfflineSession | null>(
    async () => (sessionId ? ((await getDB().sessions.get(sessionId)) ?? null) : null),
    [sessionId],
  );

  React.useEffect(() => {
    if (set && !sessionId) void startOfflineSession(examId).then((s) => setSessionId(s.id));
  }, [set, sessionId, examId]);

  if (set === undefined || (set && session === undefined)) {
    return (
      <main id="main" className="mx-auto flex min-h-dvh max-w-[720px] flex-col gap-3 p-4" aria-busy="true">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-24" />
      </main>
    );
  }
  if (!set) {
    return (
      <main id="main" className="mx-auto max-w-md p-6">
        <h1 className="mb-2 text-xl font-bold">{TERMS.offlineLibrary}</h1>
        <EmptyState action={<Link href="/exams/offline" className={buttonVariants()}>Back</Link>}>
          This practice set is not on this device. Download it from Practice while online.
        </EmptyState>
      </main>
    );
  }
  if (!session) return null;

  // Resume where the learner left off until they navigate.
  const index = chosenIndex ?? Math.min(session.answers.length, set.items.length - 1);
  const item = set.items[index];
  const answered = session.answers.find((a) => a.question_version_id === item?.question_version_id);
  const finished = session.status !== "in_progress";

  const choose = async (key: string) => {
    if (answered || finished) return;
    const correct = key === item.correct_key;
    await getDB().sessions.update(session.id, {
      answers: [...session.answers, { question_version_id: item.question_version_id, selected_key: key, answered_at: new Date().toISOString() }],
      local_correct: session.local_correct + (correct ? 1 : 0),
    });
  };

  const finish = async () => {
    await getDB().sessions.update(session.id, { status: "waiting", finished_at: new Date().toISOString() });
    if (online) await syncOfflineSessions().catch(() => undefined);
  };

  if (finished) {
    const confirmed = session.status === "synced";
    return (
      <main id="main" className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-3 px-6 py-10 text-center">
        <span aria-hidden className="mb-2 grid size-24 place-items-center bg-primary-soft">
          <span className="grid size-16 place-items-center bg-primary text-primary-ink">
            <Check className="size-8" strokeWidth={3} />
          </span>
        </span>
        <h1 className="text-2xl font-semibold">{TERMS.practice} finished</h1>
        <p className="text-[0.9375rem] text-ink-2">
          <span className="font-semibold text-ink">{session.local_correct}</span> of{" "}
          <span className="font-semibold text-ink">{session.total}</span> correct on this device
        </p>
        {confirmed ? (
          <>
            <StatusTag tone="success">{STATUS.synced}</StatusTag>
            <p className="tnum text-sm text-ink-3">{num(xpTotal(session.xp_awarded))} XP confirmed by Sulong.</p>
          </>
        ) : (
          <>
            <StatusTag tone="neutral" icon={CloudOff}>
              {STATUS.waitingToSync}
            </StatusTag>
            <p className="max-w-[34ch] text-sm text-ink-3">
              Your answers sync when you are online. XP is confirmed after the server checks them.
            </p>
          </>
        )}
        <Link href="/exams/offline" className={cn(buttonVariants({ variant: "primary", size: "lg" }), "mt-4 w-full")}>
          Back to {TERMS.offlineLibrary}
        </Link>
      </main>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col bg-bg">
      <header className="sticky top-0 z-30">
        <div className="stitched bg-board text-board-ink">
          <div className="mx-auto flex min-h-14 max-w-[720px] items-center gap-1.5 py-1.5 pr-1 pl-4 md:px-4">
            <div className="min-w-0 flex-1">
              <p className="truncate font-label text-[0.9375rem] leading-tight font-bold">{set.exam.title}</p>
              <span className="flex items-center gap-1 text-xs text-board-ink/80">
                <CloudOff aria-hidden className="size-3.5" /> {online ? "Saved on device" : "Saved offline"}
              </span>
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label="More actions"
                className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-white/10 data-[state=open]:bg-white/15"
              >
                <MoreVertical aria-hidden className="size-5" />
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuItem tone="danger" onSelect={() => router.push("/exams/offline")}>
                  <LogOut aria-hidden className="rotate-180" />
                  {ACTIONS.exit} practice
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
        <div className="mx-auto max-w-[720px] border-b border-line-strong bg-surface px-4 py-2.5">
          <div className="mb-1.5 flex items-baseline justify-between">
            <span className="measure text-sm text-ink-3">
              Question {index + 1} of {set.items.length}
            </span>
            <span className="label">{session.answers.length} answered</span>
          </div>
          <div>
            <ProgressBar value={session.answers.length} max={set.items.length} size="sm" />
          </div>
        </div>
      </header>
      <main id="main" className="mx-auto flex w-full max-w-[760px] flex-1 flex-col md:px-6 md:pt-5">
        <article className="margin-leaf ruled flex-1 border-b border-line bg-surface pt-3 pr-4 pb-6 md:flex-none md:border md:pr-6">
          <span aria-hidden className="measure absolute top-3 left-0 w-[var(--margin-w)] text-center text-[1.0625rem] leading-[var(--rule-pitch)] text-ink-3">
            {index + 1}
          </span>
          <h1 className="measure min-h-[var(--rule-pitch)] text-sm text-ink-3">
            Question {index + 1} of {set.items.length}
          </h1>
          <p id={stemId} className="mt-[var(--rule-pitch)] mb-[var(--rule-pitch)] text-lg leading-[var(--rule-pitch)] font-semibold">
            {item.stem}
          </p>
          <ChoiceList
            key={item.question_version_id}
            choices={item.choices}
            selected={answered?.selected_key ?? null}
            onSelect={(k) => void choose(k)}
            labelledBy={stemId}
            locked={Boolean(answered)}
            feedback={answered ? { is_correct: answered.selected_key === item.correct_key, correct_key: item.correct_key, explanation: item.explanation } : null}
          />
        </article>
        {answered ? (
          <section
            aria-live="polite"
            className={cn(
              "mx-4 mt-3 border border-l-[3px] border-line bg-surface p-3.5 md:mx-0",
              answered.selected_key === item.correct_key ? "border-l-success-fill" : "border-l-danger",
            )}
          >
            <h2
              className={cn(
                "mb-1 flex items-center gap-2 font-semibold",
                answered.selected_key === item.correct_key ? "text-success" : "text-danger-deep",
              )}
            >
              <Mark kind={answered.selected_key === item.correct_key ? "tick" : "cross"} />
              {answered.selected_key === item.correct_key ? "Correct" : `Not quite. The answer is ${item.correct_key}.`}
            </h2>
            <p className="text-sm text-ink-2">{item.explanation}</p>
          </section>
        ) : null}
      </main>
      <nav
        aria-label="Question actions"
        className="pb-[env(safe-area-inset-bottom)]"
      >
        <div className="mx-auto flex max-w-[720px] items-center justify-between gap-2.5 px-4 pt-2 pb-6 md:px-6">
          <Button
            size="lg"
            variant="secondary"
            className="w-12 shrink-0 px-0"
            disabled={index === 0}
            onClick={() => setIndex(index - 1)}
            aria-label={ACTIONS.previous}
          >
            <ChevronLeft aria-hidden />
          </Button>
          {index < set.items.length - 1 ? (
            <Button size="lg" variant="primary" className="min-w-[132px]" onClick={() => setIndex(index + 1)}>
              {ACTIONS.next}
              <ChevronRight aria-hidden />
            </Button>
          ) : (
            <Button size="lg" variant="primary" className="min-w-[132px]" onClick={() => void finish()}>
              Finish
            </Button>
          )}
        </div>
      </nav>
    </div>
  );
}
