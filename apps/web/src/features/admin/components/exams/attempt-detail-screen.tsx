"use client";

import * as React from "react";
import Link from "next/link";
import { Check, X } from "lucide-react";
import type { AdminAttemptDetail } from "@sulong/contracts";
import { useAdminQuery } from "@/features/admin/api/admin";
import { AdminPage, StatList } from "@/features/admin/components/common";
import { qk } from "@/shared/lib/query";
import { clockTime, countdown, longDate, pct } from "@/shared/lib/format";
import { cn } from "@/shared/lib/utils";
import { Section, SectionHeader } from "@/shared/ui/section";
import { SkeletonRows } from "@/shared/ui/skeleton";
import { ErrorState } from "@/shared/ui/states";
import { StatusTag } from "@/shared/ui/status-tag";
import { ADMIN_FEEDBACK, ADMIN_TERMS, ATTEMPT_STATUS_LABEL, MODE_LABEL, STATUS } from "@/shared/content";

const when = (iso: string) => `${longDate(iso)}, ${clockTime(iso)}`;

/** Read-only attempt detail (from C12 and C13). In-progress attempts refresh every 15 s. */
export function AttemptDetailScreen({ attemptId }: { attemptId: string }) {
  const q = useAdminQuery<AdminAttemptDetail>(qk.admin.attempt(attemptId), `/admin/attempts/${attemptId}`);
  const live = q.data?.status === "in_progress";
  // Poll only while live.
  const { refetch } = q;
  React.useEffect(() => {
    if (!live) return;
    const t = setInterval(() => void refetch(), 15_000);
    return () => clearInterval(t);
  }, [live, refetch]);

  if (q.isPending) {
    return (
      <AdminPage title={ADMIN_TERMS.attemptDetail}>
        <Section busy>
          <SkeletonRows rows={5} />
        </Section>
      </AdminPage>
    );
  }
  if (q.isError || !q.data) {
    return (
      <AdminPage title={ADMIN_TERMS.attemptDetail}>
        <ErrorState message={ADMIN_FEEDBACK.loadFailed("this attempt")} error={q.error} onRetry={() => q.refetch()} retrying={q.isRefetching} />
      </AdminPage>
    );
  }
  const a = q.data;
  const remaining = a.deadline_at ? new Date(a.deadline_at).getTime() - new Date(a.server_now).getTime() : null;
  const correct = a.items.filter((i) => i.is_correct).length;

  return (
    <AdminPage
      title={`${a.user.display_name}: ${a.exam_title}`}
      description="Read-only. Learners' answers cannot be changed from here."
      actions={
        <Link href={`/admin/exams/${a.exam_id}/results`} className="link text-sm">
          All results for this exam
        </Link>
      }
    >
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Section aria-labelledby="ad-items" className="order-2 lg:order-1">
          <SectionHeader id="ad-items" title="Answers" meta={`${a.items.length} items`} />
          {a.items.length === 0 ? (
            <p className="text-sm text-ink-2">No answers yet.</p>
          ) : (
            <ol className="divide-y divide-line">
              {a.items.map((it) => (
                <li key={it.position} className="flex flex-col gap-2 py-4">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-ink-3">
                    <span className="font-semibold text-ink-2">Question {it.position}</span>
                    <span aria-hidden>·</span>
                    <span>{it.topic}</span>
                    {it.selected_key == null ? (
                      <StatusTag tone="neutral" icon={null}>Unanswered</StatusTag>
                    ) : it.is_correct ? (
                      <StatusTag tone="success">Correct</StatusTag>
                    ) : (
                      <StatusTag tone="danger" icon={X}>Incorrect</StatusTag>
                    )}
                  </div>
                  <p className="font-semibold whitespace-pre-line">{it.stem}</p>
                  <ul className="flex flex-col gap-1">
                    {it.choices.map((c) => {
                      const isCorrect = c.key === it.correct_key;
                      const isSelected = c.key === it.selected_key;
                      return (
                        <li
                          key={c.key}
                          className={cn(
                            "flex items-start gap-2 border px-3 py-2 text-sm",
                            isCorrect ? "border-success" : isSelected ? "border-danger" : "border-line",
                          )}
                        >
                          <span className="font-bold">{c.key}.</span>
                          <span className="flex-1">{c.text}</span>
                          {isCorrect ? (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-success">
                              <Check aria-hidden className="size-4" /> Correct answer
                            </span>
                          ) : null}
                          {isSelected ? (
                            <span className={cn("inline-flex items-center gap-1 text-xs font-semibold", isCorrect ? "text-success" : "text-danger")}>
                              {!isCorrect ? <X aria-hidden className="size-4" /> : null} Learner&apos;s answer
                            </span>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                  {it.explanation ? <p className="text-sm text-ink-2">{it.explanation}</p> : null}
                </li>
              ))}
            </ol>
          )}
        </Section>
        <Section aria-labelledby="ad-summary" className="order-1 self-start lg:order-2">
          <SectionHeader id="ad-summary" title="Summary" />
          <StatList
            items={[
              { label: "Learner", value: <span className="break-all">{a.user.email}</span> },
              { label: "Mode", value: MODE_LABEL[a.mode] ?? a.mode },
              { label: "Status", value: ATTEMPT_STATUS_LABEL[a.status] ?? a.status },
              { label: "Answered", value: `${a.answered} of ${a.total}` },
              { label: "Correct", value: `${correct} of ${a.total}` },
              { label: "Score", value: pct(a.score_pct) },
              ...(a.passed == null ? [] : [{ label: "Result", value: a.passed ? STATUS.passed : STATUS.needsImprovement }]),
              { label: "Started", value: when(a.started_at) },
              ...(a.submitted_at ? [{ label: "Submitted", value: when(a.submitted_at) }] : []),
              ...(a.status === "in_progress"
                ? [{ label: "Time remaining", value: remaining == null ? "Untimed" : countdown(remaining), hint: remaining == null ? undefined : "at last refresh" }]
                : []),
            ]}
          />
        </Section>
      </div>
    </AdminPage>
  );
}
