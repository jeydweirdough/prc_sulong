"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useExamModes } from "@/features/exams/api/exams";
import { useStartReview } from "@/features/examination/api/attempts";
import { useAnalytics } from "@/features/progress/api/progress";
import { ERRORS, MESSAGES, REASONS, TERMS } from "@/shared/content";
import { isApiError } from "@/shared/lib/api";
import { useOnline } from "@/shared/lib/connectivity";
import { Button } from "@/shared/ui/button";
import { PageHeader, Section, SectionHeader } from "@/shared/ui/section";
import { ShowMore } from "@/shared/ui/disclosure";
import { Tile } from "@/shared/ui/kit";
import { RotateCcw } from "lucide-react";
import { Skeleton, SkeletonRows } from "@/shared/ui/skeleton";
import { DisabledReason, EmptyState, ErrorState } from "@/shared/ui/states";
import { Content } from "@/shared/components/app-shell";
import { ReviewTopicItem } from "./review-topic-item";

/** B11 Review: items due today, one start action, and weak topics. */
export function ReviewScreen() {
  const router = useRouter();
  const online = useOnline();
  const modes = useExamModes();
  const analytics = useAnalytics();
  const start = useStartReview();
  const reasonId = React.useId();
  const review = modes.data?.find((m) => m.mode === "review");
  const weak = [...(analytics.data?.topics ?? [])].sort((a, b) => a.accuracy_pct - b.accuracy_pct).slice(0, 5);
  const blocked = !online ? REASONS.needsConnection : review && !review.available ? review.unavailable_reason : null;

  return (
    <Content wide={false}>
      <PageHeader title={TERMS.review} message={MESSAGES.review} />

      <Section aria-labelledby="due-h" busy={modes.isPending} className="relative isolate overflow-hidden">
        <span aria-hidden className="pointer-events-none absolute -top-10 -right-10 -z-10 size-36 bg-primary-soft" />
        <div className="relative mb-3 flex items-center gap-3">
          <Tile icon={RotateCcw} tone="solid" round />
          <SectionHeader id="due-h" title="Due Today" className="mb-0" />
        </div>
        {modes.isPending ? (
          <>
            <Skeleton className="h-5 w-1/2" />
            <Skeleton className="mt-4 h-12 w-48" />
          </>
        ) : modes.isError && !modes.data ? (
          <ErrorState message={ERRORS.exams} error={modes.error} onRetry={() => void modes.refetch()} retrying={modes.isRefetching} />
        ) : (
          <>
            <p className="tnum mb-1 text-lg font-semibold">{review?.status_line ?? "Questions you missed, spaced over time."}</p>
            <p className="mb-4 text-sm text-ink-3">Untimed. See the answer after each question.</p>
            <Button
              variant="primary"
              size="lg"
              className="w-full md:w-auto"
              loading={start.isPending}
              disabledReasonId={blocked ? reasonId : undefined}
              onClick={() =>
                start.mutate(undefined, {
                  onSuccess: (a) => router.push(`/attempts/${a.id}`),
                })
              }
            >
              Start Review
            </Button>
            {blocked ? (
              <DisabledReason id={reasonId} icon={!online ? "offline" : "alert"} className="mt-2">
                {blocked}
              </DisabledReason>
            ) : null}
            {start.error ? (
              <p role="alert" className="mt-2 text-sm text-danger">
                {isApiError(start.error) ? start.error.message : ERRORS.generic}
              </p>
            ) : null}
          </>
        )}
      </Section>

      <Section aria-labelledby="weak-h" busy={analytics.isPending}>
        <SectionHeader id="weak-h" title="Weak Topics" />
        {analytics.isPending ? (
          <SkeletonRows rows={3} />
        ) : analytics.isError && !analytics.data ? (
          <ErrorState message={ERRORS.overviewSection("weak topics")} error={analytics.error} onRetry={() => void analytics.refetch()} />
        ) : weak.length ? (
          <div className="flex flex-col">
            <ShowMore
              items={weak}
              initial={3}
              className="divide-y divide-line"
              render={(t) => (
                <ReviewTopicItem key={t.topic} topic={t.topic} subject={t.subject} accuracyPct={t.accuracy_pct} count={t.answered} countNoun="answers" offline={!online} />
              )}
            />
          </div>
        ) : (
          <EmptyState>After your first exam, topics to strengthen will appear here.</EmptyState>
        )}
      </Section>
    </Content>
  );
}
