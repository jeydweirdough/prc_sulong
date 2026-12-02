"use client";

import Link from "next/link";
import { HistoryRow } from "./history-row";
import { Content } from "@/shared/components/app-shell";
import { ACTIONS, MESSAGES, TERMS } from "@/shared/content";
import { useOnline } from "@/shared/lib/connectivity";
import { Button, textLinkClass } from "@/shared/ui/button";
import { PageHeader, Section } from "@/shared/ui/section";
import { SkeletonRows } from "@/shared/ui/skeleton";
import { DisabledReason, EmptyState, ErrorState } from "@/shared/ui/states";
import { REASONS } from "@/shared/content";
import { useHistory } from "../api/progress";

/** B18 Exam History: every attempt, newest first, with cursor "Load More". */
export function HistoryScreen() {
  const online = useOnline();
  const q = useHistory();
  const items = q.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <Content wide={false}>
      <PageHeader title={TERMS.examHistory} message={MESSAGES.progress} />
      <Section aria-labelledby="history-h" busy={q.isPending} className="pb-1 md:pb-2">
        <h2 id="history-h" className="text-lg leading-tight font-semibold">
          All exams
        </h2>
        {q.isPending ? (
          <SkeletonRows rows={6} />
        ) : q.isError && !q.data ? (
          <ErrorState
            message="We couldn't load your exam history."
            error={q.error}
            onRetry={() => void q.refetch()}
            retrying={q.isRefetching}
          />
        ) : items.length ? (
          <ul className="divide-y divide-line">
            {items.map((a) => (
              <HistoryRow key={a.id} attempt={a} />
            ))}
          </ul>
        ) : (
          <EmptyState
            action={
              <Link href="/exams" className={textLinkClass}>
                Choose an exam
              </Link>
            }
          >
            No exams yet. Your results will appear here after your first session.
          </EmptyState>
        )}
        {q.isFetchNextPageError ? (
          <ErrorState message="We couldn't load more exams." error={q.error} onRetry={() => void q.fetchNextPage()} />
        ) : null}
      </Section>
      {q.hasNextPage ? (
        <div className="flex flex-col items-center gap-1.5">
          {online ? (
            <Button onClick={() => void q.fetchNextPage()} loading={q.isFetchingNextPage}>
              {ACTIONS.loadMore}
            </Button>
          ) : (
            <>
              <Button disabledReasonId="more-offline">{ACTIONS.loadMore}</Button>
              <DisabledReason id="more-offline" icon="offline">
                {REASONS.needsConnection}
              </DisabledReason>
            </>
          )}
        </div>
      ) : null}
    </Content>
  );
}
