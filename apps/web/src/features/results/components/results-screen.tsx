"use client";

import Link from "next/link";
import { AlertTriangle, Clock, Sparkles, Target } from "lucide-react";
import {
  useAnswerReview,
  useResults,
} from "@/features/examination/api/attempts";
import { GoalList } from "@/features/progress/components/goal-list";
import { Pill, SoftBar, StatChip, Tile } from "@/shared/ui/kit";
import { ReviewTopicItem } from "@/features/review/components/review-topic-item";
import {
  ACTIONS,
  ERRORS,
  MESSAGES,
  MODE_LABEL,
  STATUS,
  TERMS,
  xpEventLabel,
} from "@/shared/content";
import { durationShort, num, ofCount, pct } from "@/shared/lib/format";
import { useOnline } from "@/shared/lib/connectivity";
import { cn } from "@/shared/lib/utils";
import { buttonVariants } from "@/shared/ui/button";
import { ShowMore } from "@/shared/ui/disclosure";
import { Mark } from "@/shared/ui/mark";
import { PageHeader, Section, SectionHeader } from "@/shared/ui/section";
import { Loader } from "@/shared/ui/loader";
import { StatusTag } from "@/shared/ui/status-tag";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/ui/tabs";
import { EmptyState, ErrorState } from "@/shared/ui/states";
import { Content } from "@/shared/components/app-shell";
import { ScoreRing } from "./score-ring";

/** B08 Exam Results. Three tabs so nothing needs a long scroll: Score, XP & Goals, Topics (with recommended review). Actions stay below the tabs. */
export function ResultsScreen({ attemptId }: { attemptId: string }) {
  const {
    data: r,
    isPending,
    error,
    refetch,
    isRefetching,
  } = useResults(attemptId);
  // Prefetch Answer Review so it opens instantly.
  useAnswerReview(attemptId);
  const online = useOnline();

  if (isPending) {
    return (
      <Content wide={false}>
        <Loader context="results" />
      </Content>
    );
  }
  if (!r) {
    return (
      <Content wide={false}>
        <PageHeader title={TERMS.examResults} />
        <Section>
          <ErrorState
            message="We couldn't load your results."
            error={error}
            onRetry={() => void refetch()}
            retrying={isRefetching}
          />
        </Section>
      </Content>
    );
  }

  const graded = r.passed !== null;
  const message =
    r.passed === false ? MESSAGES.needsImprovement : MESSAGES.passed; // Approved copy only; the API message is not shown.
  const xpTotal = r.xp_awarded.reduce((s, x) => s + x.amount, 0);
  const weak = [...r.topics].sort((a, b) => a.accuracy_pct - b.accuracy_pct);
  // Green for a pass (and for ungraded practice, which has no pass line); amber when it needs improvement.
  const tone = r.passed === false ? "warning" : "success";
  const verdict = !graded
    ? STATUS.completed
    : r.passed
      ? STATUS.passed
      : STATUS.needsImprovement;
  const title = r.exam_title.startsWith(MODE_LABEL[r.mode])
    ? r.exam_title
    : `${MODE_LABEL[r.mode]} · ${r.exam_title}`;

  return (
    <Content wide={false}>
      <PageHeader title={TERMS.examResults} message={message}>
        <p className="text-sm text-ink-3">{title}</p>
      </PageHeader>

      <Tabs defaultValue="score">
        <TabsList aria-label="Result sections" className="sm:w-full">
          <TabsTrigger value="score">Score</TabsTrigger>
          <TabsTrigger value="xp">XP & Goals</TabsTrigger>
          <TabsTrigger value="topics">Topics</TabsTrigger>
        </TabsList>

        <TabsContent value="score">
          <Section
            aria-labelledby="score-h"
            className="flex flex-col items-center px-5 pt-6 pb-5 text-center md:px-6"
          >
            <h2 id="score-h" className="sr-only">
              Score
            </h2>
            {r.status === "expired" ? (
              <p className="mb-4 bg-warning-soft px-3 py-1 text-xs font-medium text-warning">
                {TERMS.timesUp}. Your exam was submitted when time ran out.
              </p>
            ) : null}
            <ScoreRing value={r.score_pct} tone={tone}>
              <span className="tnum text-[2.25rem] font-bold tracking-[-0.02em] text-ink">
                {pct(r.score_pct)}
              </span>
              <span className="mt-1.5 text-xs text-ink-3">score</span>
            </ScoreRing>
            <p
              className={cn(
                "mt-4 inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold",
                !graded
                  ? "bg-primary-soft text-primary"
                  : r.passed
                    ? "bg-success-soft text-success"
                    : "bg-warning-soft text-warning",
              )}
            >
              {graded ? (
                <Mark kind={r.passed ? "tick" : "part"} size={16} />
              ) : null}
              {verdict}
            </p>
            <p className="mt-2 text-[0.9375rem] text-ink-2">
              <span className="font-semibold text-ink">{r.correct}</span> of{" "}
              <span className="font-semibold text-ink">{r.total}</span> correct
            </p>

            <div className="mt-5 grid w-full grid-cols-2 gap-2.5 text-left">
              <StatChip
                icon={Clock}
                label="Time used"
                value={durationShort(r.duration_seconds_used)}
              />
              {r.passing_score != null ? (
                <StatChip
                  icon={Target}
                  label={TERMS.passingMark}
                  value={`${r.passing_score}%`}
                />
              ) : (
                <StatChip
                  icon={Target}
                  label="Correct"
                  value={`${r.correct}/${r.total}`}
                />
              )}
            </div>
            {r.passing_score != null && r.mode === "mock_board" ? (
              <p className="mt-2.5 w-full text-left text-xs text-ink-2">
                On the LET, every part must also reach at least 50%.
              </p>
            ) : null}
            <p className="mt-3 text-xs text-ink-3">
              Scores are practice results, not LET results.
            </p>
          </Section>
        </TabsContent>

        <TabsContent value="xp">
          <Section aria-labelledby="xp-h">
            <SectionHeader
              id="xp-h"
              title="XP Earned"
              meta={xpTotal ? `${num(xpTotal)} XP` : undefined}
            />
            {r.xp_awarded.length ? (
              <ul className="flex flex-col gap-2">
                {r.xp_awarded.map((x) => (
                  <li
                    key={x.event}
                    className="flex min-h-14 items-center gap-3 bg-surface-2 px-3 py-2"
                  >
                    <Tile
                      icon={Sparkles}
                      size="sm"
                      round
                      className="bg-surface"
                    />
                    <span className="min-w-0 flex-1 text-[0.9375rem] font-medium">
                      {xpEventLabel(x.event)}
                    </span>
                    <Pill tone="primary">+{num(x.amount)} XP</Pill>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState>No XP for this attempt.</EmptyState>
            )}
            {r.goals_completed.length ? (
              <div className="mt-4">
                <h3 className="mb-1 text-sm font-semibold text-ink">
                  Goals completed
                </h3>
                <GoalList goals={r.goals_completed} linked={false} />
              </div>
            ) : null}
          </Section>
        </TabsContent>

        <TabsContent value="topics" className="flex flex-col gap-4">
          <Section aria-labelledby="topics-h">
            <SectionHeader id="topics-h" title="Topic Breakdown" />
            {r.topics.length ? (
              <>
                <p className="mb-1 flex flex-wrap items-center gap-2 text-xs text-ink-3">
                  <span>Key</span>
                  <StatusTag tone="success">Correct</StatusTag>
                  <StatusTag tone="warning">Missed</StatusTag>
                </p>
                <ShowMore
                  items={r.topics}
                  initial={4}
                  className="divide-y divide-line"
                  render={(t) => (
                    <li key={t.topic} className="py-3.5">
                      <div className="mb-2.5 flex items-start gap-3">
                        <Tile size="sm">{t.topic.charAt(0)}</Tile>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[0.9375rem] leading-snug font-semibold">
                            {t.topic}
                          </span>
                          <span className="block text-xs text-ink-3">
                            {t.subject}
                          </span>
                        </span>
                        <span className="flex flex-col items-end">
                          <span className="tnum text-[0.9375rem] font-semibold">
                            {pct(t.accuracy_pct)}
                          </span>
                          <span className="tnum text-xs text-ink-3">
                            {t.correct}/{t.total}
                          </span>
                        </span>
                      </div>
                      <SoftBar
                        segments={[
                          { value: t.correct, tone: "success" },
                          { value: t.total - t.correct, tone: "warning" },
                        ]}
                        max={t.total}
                        label={`${ofCount(t.correct, t.total)} correct`}
                      />
                    </li>
                  )}
                />
              </>
            ) : (
              <EmptyState>
                Topic results appear after you answer questions.
              </EmptyState>
            )}
          </Section>

          {r.passed === false && weak.length ? (
            <Section aria-labelledby="weak-h">
              <SectionHeader id="weak-h" title={TERMS.recommendedReview} />
              <ul className="divide-y divide-line">
                {weak.slice(0, 2).map((t) => (
                  <ReviewTopicItem
                    key={t.topic}
                    topic={t.topic}
                    subject={t.subject}
                    accuracyPct={t.accuracy_pct}
                    count={t.total}
                    offline={!online}
                  />
                ))}
              </ul>
            </Section>
          ) : null}
        </TabsContent>
      </Tabs>

      <div className="flex flex-col gap-2.5 md:flex-row">
        <Link
          href={`/attempts/${attemptId}/review`}
          className={cn(
            buttonVariants({ variant: "primary", size: "lg" }),
            "w-full md:w-auto",
          )}
        >
          {ACTIONS.answerReview}
        </Link>
        <Link
          href="/home"
          className={cn(
            buttonVariants({ variant: "ghost", size: "lg" }),
            "w-full bg-primary-soft text-primary hover:bg-primary-soft/70 md:w-auto",
          )}
        >
          {ACTIONS.backToHome}
        </Link>
      </div>
      {error ? (
        <p className="flex items-center gap-1.5 text-xs text-ink-2">
          <AlertTriangle aria-hidden className="size-4" /> {ERRORS.network}
        </p>
      ) : null}
    </Content>
  );
}
