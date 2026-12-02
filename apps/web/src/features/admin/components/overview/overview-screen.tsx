"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { AdminOverview } from "@sulong/contracts";
import { useAdminQuery } from "@/features/admin/api/admin";
import { AdminPage, StatList } from "@/features/admin/components/common";
import { qk } from "@/shared/lib/query";
import { num, pct } from "@/shared/lib/format";
import { Section, SectionHeader } from "@/shared/ui/section";
import { SkeletonRows } from "@/shared/ui/skeleton";
import { ErrorState } from "@/shared/ui/states";
import { ProgressBar } from "@/shared/ui/progress-bar";
import { ADMIN_FEEDBACK, ADMIN_TERMS, CONTENT_STATUS_LABEL } from "@/shared/content";

const QUICK_LINKS = [
  { href: "/admin/questions/new", label: "Write a question", note: ADMIN_TERMS.questionEditor },
  { href: "/admin/questions/import", label: "Import questions from CSV", note: ADMIN_TERMS.questionImport },
  { href: "/admin/exams/new", label: "Build an exam", note: ADMIN_TERMS.examBuilder },
  { href: "/admin/exams/monitoring", label: "Watch live attempts", note: ADMIN_TERMS.examMonitoring },
  { href: "/admin/announcements", label: "Post an announcement", note: ADMIN_TERMS.announcements },
  { href: "/admin/audit-logs", label: "Review recent changes", note: ADMIN_TERMS.auditLogs },
];

/** C01 Admin Overview: compact stats, question counts by status and quick links. No hero tiles. */
export function OverviewScreen() {
  const q = useAdminQuery<AdminOverview>(qk.admin.overview, "/admin/overview", { refetchInterval: 60_000 });
  const d = q.data;
  const totalQuestions = d ? d.questions.draft + d.questions.published + d.questions.archived : 0;

  return (
    <AdminPage title={ADMIN_TERMS.overview} description="Learner activity over the last 7 days, the question bank and common tasks.">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <Section aria-labelledby="ov-activity" busy={q.isPending}>
          <SectionHeader id="ov-activity" title="Activity" meta="Last 7 days" action={{ href: "/admin/reports", label: "Reports" }} />
          {q.isPending ? (
            <SkeletonRows rows={5} />
          ) : q.isError ? (
            <ErrorState message={ADMIN_FEEDBACK.loadFailed("the overview")} error={q.error} onRetry={() => q.refetch()} retrying={q.isRefetching} />
          ) : d ? (
            <StatList
              items={[
                { label: "Learners", value: num(d.learners) },
                { label: "Active in 7 days", value: num(d.active_7d), hint: d.learners ? pct((d.active_7d / d.learners) * 100) : undefined },
                { label: "Attempts in 7 days", value: num(d.attempts_7d) },
                { label: "Average score", value: d.avg_score_7d == null ? "No finished attempts" : pct(d.avg_score_7d) },
                {
                  label: "Live attempts",
                  value: (
                    <Link href="/admin/exams/monitoring" className="link">
                      {num(d.live_attempts)}
                    </Link>
                  ),
                },
              ]}
            />
          ) : null}
        </Section>

        <Section aria-labelledby="ov-questions" busy={q.isPending}>
          <SectionHeader id="ov-questions" title="Questions" meta={d ? `${num(totalQuestions)} total` : undefined} action={{ href: "/admin/questions", label: ADMIN_TERMS.questionBank }} />
          {q.isPending ? (
            <SkeletonRows rows={3} />
          ) : d ? (
            <ul className="flex flex-col gap-3">
              {(["published", "draft", "archived"] as const).map((s) => (
                <li key={s} className="flex flex-col gap-1.5">
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <Link href={`/admin/questions?status=${s}`} className="link">
                      {CONTENT_STATUS_LABEL[s]}
                    </Link>
                    <span className="tnum font-semibold">{num(d.questions[s])}</span>
                  </div>
                  <ProgressBar value={d.questions[s]} max={totalQuestions} size="sm" />
                </li>
              ))}
            </ul>
          ) : null}
        </Section>
      </div>

      <Section aria-labelledby="ov-tasks">
        <SectionHeader id="ov-tasks" title="Common tasks" />
        <ul className="grid divide-y divide-line md:grid-cols-2 md:divide-y-0 md:gap-x-6">
          {QUICK_LINKS.map((l) => (
            <li key={l.href} className="md:border-b md:border-line md:[&:nth-last-child(-n+2)]:border-b-0">
              <Link href={l.href} className="group flex min-h-14 items-center justify-between gap-3 py-2">
                <span className="flex flex-col">
                  <span className="font-semibold group-hover:underline">{l.label}</span>
                  <span className="text-xs text-ink-3">{l.note}</span>
                </span>
                <ArrowRight aria-hidden className="size-5 shrink-0 text-ink-3 group-hover:text-ink" />
              </Link>
            </li>
          ))}
        </ul>
      </Section>
    </AdminPage>
  );
}
