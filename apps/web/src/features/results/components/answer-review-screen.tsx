"use client";

import * as React from "react";
import { Flag } from "lucide-react";
import { useAnswerReview } from "@/features/examination/api/attempts";
import { LEARNER_DISCLOSURE, TERMS } from "@/shared/content";
import { cn } from "@/shared/lib/utils";
import { Content } from "@/shared/components/app-shell";
import { Details } from "@/shared/ui/disclosure";
import { Mark } from "@/shared/ui/mark";
import { Oval } from "@/shared/ui/oval";
import { PageHeader, Section } from "@/shared/ui/section";
import { Skeleton } from "@/shared/ui/skeleton";
import { EmptyState, ErrorState } from "@/shared/ui/states";
import { Tabs, TabsList, TabsTrigger } from "@/shared/ui/tabs";
import { Pill, Tile } from "@/shared/ui/kit";

type Filter = "all" | "incorrect" | "marked";

/**
 * B09 Answer Review: every item with the learner's answer and the correct answer; each explanation opens on tap.
 * Each item is a ruled leaf with its number in the red margin, matching the exam screen.
 */
export function AnswerReviewScreen({ attemptId }: { attemptId: string }) {
  const { data, isPending, error, refetch, isRefetching } = useAnswerReview(attemptId);
  const [filter, setFilter] = React.useState<Filter>("all");
  const items = data?.items ?? [];
  const shown = items.filter((i) => (filter === "incorrect" ? !i.is_correct : filter === "marked" ? i.marked : true));
  const counts = { all: items.length, incorrect: items.filter((i) => !i.is_correct).length, marked: items.filter((i) => i.marked).length };

  const correct = counts.all - counts.incorrect;
  const trigger =
    "mb-0 min-h-11 flex-1 border-0 px-2 data-[state=active]:bg-surface sm:flex-1";

  return (
    <Content wide={false}>
      <PageHeader title={TERMS.answerReview} />
      {data && items.length ? (
        <Section aria-label="Summary" className="flex items-center gap-4">
          <Tile size="lg" round className="tnum text-sm">
            {correct}/{counts.all}
          </Tile>
          <div className="min-w-0 flex-1">
            <p className="text-[0.9375rem] font-semibold">
              {correct} of {counts.all} correct
            </p>
            <p className="mt-1.5 flex flex-wrap gap-1.5">
              <Pill tone="primary">
                <Mark kind="tick" size={12} className="mr-1" />
                Correct {correct}
              </Pill>
              <Pill tone="warning">
                <Mark kind="cross" size={12} className="mr-1 text-warning" />
                Incorrect {counts.incorrect}
              </Pill>
              {counts.marked ? (
                <Pill>
                  <Flag aria-hidden className="mr-1 size-3" />
                  Marked {counts.marked}
                </Pill>
              ) : null}
            </p>
          </div>
        </Section>
      ) : null}
      <Tabs value={filter} onValueChange={(v) => setFilter(v as Filter)}>
        <TabsList aria-label="Filter questions" className="w-full gap-1 border-0 bg-surface-2 p-1 sm:w-full">
          <TabsTrigger value="all" className={trigger}>
            All ({counts.all})
          </TabsTrigger>
          <TabsTrigger value="incorrect" className={trigger}>
            Incorrect ({counts.incorrect})
          </TabsTrigger>
          <TabsTrigger value="marked" className={trigger}>
            Marked ({counts.marked})
          </TabsTrigger>
        </TabsList>
      </Tabs>
      {isPending ? (
        <Section busy>
          <Skeleton className="h-5 w-3/4" />
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="mt-3 h-12" />
          ))}
        </Section>
      ) : !data ? (
        <Section>
          <ErrorState message="We couldn't load your answers." error={error} onRetry={() => void refetch()} retrying={isRefetching} />
        </Section>
      ) : shown.length === 0 ? (
        <Section>
          <EmptyState>
            {filter === "incorrect" ? "No incorrect answers in this exam." : filter === "marked" ? "You didn't mark any questions." : "No questions to show."}
          </EmptyState>
        </Section>
      ) : (
        <ol className="leaf-in -mx-4 border-y border-line bg-surface md:mx-0 md:border-x">
          {shown.map((it) => {
            const word = it.is_correct ? "Correct" : it.selected_key ? "Incorrect" : "Unanswered";
            return (
              <li key={it.position} className="border-line [&+&]:border-t">
                <article aria-labelledby={`q-${it.position}`} className="margin-leaf py-4 pr-4 md:pr-[18px]">
                  <span aria-hidden className="measure absolute top-4 left-0 w-[var(--margin-w)] text-center text-base leading-7 text-ink-3">
                    {it.position}
                  </span>
                  <div className="mb-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="sr-only">Question {it.position}</span>
                    <span className="label min-w-0 flex-1 truncate">{it.topic}</span>
                    {it.marked ? (
                      <span className="label inline-flex items-center gap-1 text-warning">
                        <Flag aria-hidden className="size-3.5" /> Marked
                      </span>
                    ) : null}
                    <span
                      className={cn(
                        "ml-auto inline-flex items-center gap-1.5 font-label text-xs font-bold",
                        it.is_correct ? "text-success" : it.selected_key ? "text-danger" : "text-ink-3",
                      )}
                    >
                      <Mark kind={it.is_correct ? "tick" : "cross"} struck={it.is_correct || !!it.selected_key} />
                      {word}
                    </span>
                  </div>
                  <h2 id={`q-${it.position}`} className="mb-3 text-lg leading-7 font-semibold tracking-normal">
                    {it.stem}
                  </h2>
                  <ul className="divide-y divide-line border-y border-line">
                    {it.choices.map((c) => {
                      const correct = c.key === it.correct_key;
                      const mine = c.key === it.selected_key;
                      return (
                        <li
                          key={c.key}
                          className={cn("flex min-h-12 items-center gap-3 px-2 py-2", correct ? "bg-success-soft" : mine ? "bg-danger-soft" : null)}
                        >
                          <Oval size="lg" letter={c.key} filled={mine} />
                          <span className="flex-1 text-[0.9375rem]">{c.text}</span>
                          {correct ? (
                            <span className="inline-flex items-center gap-1 text-right text-xs font-semibold text-success">
                              <Mark kind="tick" size={16} />
                              Correct answer
                            </span>
                          ) : null}
                          {mine && !correct ? (
                            <span className="inline-flex items-center gap-1 text-right text-xs font-semibold text-danger">
                              <Mark kind="cross" size={16} />
                              Your answer
                            </span>
                          ) : null}
                          {mine && correct ? <span className="sr-only">Your answer</span> : null}
                        </li>
                      );
                    })}
                  </ul>
                  {it.explanation ? (
                    <Details
                      label={LEARNER_DISCLOSURE.showExplanation}
                      openLabel={LEARNER_DISCLOSURE.hideExplanation}
                      className="mt-2"
                    >
                      <p className="max-w-[68ch] text-sm text-ink-2">{it.explanation}</p>
                    </Details>
                  ) : null}
                </article>
              </li>
            );
          })}
        </ol>
      )}
    </Content>
  );
}
