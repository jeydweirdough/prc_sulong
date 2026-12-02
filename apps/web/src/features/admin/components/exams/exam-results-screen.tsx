"use client";

import * as React from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import type { AdminAttempt, AdminExamDetail } from "@sulong/contracts";
import { useAdminQuery, useCursorList } from "@/features/admin/api/admin";
import { AdminPage, FilterBar, LoadMore, PhoneMeta, StatList, TableFrame, thead, wideCell } from "@/features/admin/components/common";
import { qk } from "@/shared/lib/query";
import { clockTime, longDate, pct } from "@/shared/lib/format";
import { Field, NativeSelect } from "@/shared/ui/field";
import { Details } from "@/shared/ui/disclosure";
import { Section, SectionHeader } from "@/shared/ui/section";
import { Skeleton, SkeletonRows } from "@/shared/ui/skeleton";
import { EmptyState, ErrorState } from "@/shared/ui/states";
import { StatusTag } from "@/shared/ui/status-tag";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";
import { ADMIN_FEEDBACK, ADMIN_TERMS, ATTEMPT_STATUS_LABEL, STATUS } from "@/shared/content";

const ScoreChart = dynamic(() => import("./score-chart"), { ssr: false, loading: () => <Skeleton className="h-56 w-full" /> });

/** 10-point bins: 0–9, 10–19, … 90–100. */
export function scoreBins(scores: number[]): { bin: string; count: number }[] {
  const bins = Array.from({ length: 10 }, (_, i) => ({ bin: i === 9 ? "90–100" : `${i * 10}–${i * 10 + 9}`, count: 0 }));
  for (const s of scores) bins[Math.min(9, Math.max(0, Math.floor(s / 10)))].count += 1;
  return bins;
}

type Finished = "submitted" | "expired";

/** C13 Exam Results: finished attempts for one exam and their score distribution. */
export function ExamResultsScreen({ examId }: { examId: string }) {
  const exam = useAdminQuery<AdminExamDetail>(qk.admin.exam(examId), `/admin/exams/${examId}`);
  const [status, setStatus] = React.useState<Finished>("submitted");
  const filters = { exam_id: examId, status };
  const list = useCursorList<AdminAttempt>(qk.admin.attempts(filters), "/admin/attempts", filters, { limit: 50 });

  const scores = list.items.map((a) => a.score_pct).filter((s): s is number => s != null);
  const bins = scoreBins(scores);
  const mean = scores.length ? scores.reduce((s, x) => s + x, 0) / scores.length : null;
  const passed = list.items.filter((a) => a.passed === true).length;
  const graded = list.items.filter((a) => a.passed != null).length;
  const title = exam.data?.exam.title;

  return (
    <AdminPage
      title={title ? `${ADMIN_TERMS.examResults}: ${title}` : ADMIN_TERMS.examResults}
      description="Finished attempts for this exam."
      actions={
        <Link href={`/admin/exams/${examId}`} className="link text-sm">
          {ADMIN_TERMS.examSettings}
        </Link>
      }
    >
      <FilterBar label="Filter results" className="lg:grid-cols-[240px]">
        <Field id="res-status" label="Attempt status">
          {(p) => (
            <NativeSelect {...p} value={status} onChange={(e) => setStatus(e.target.value as Finished)}>
              <option value="submitted">{ATTEMPT_STATUS_LABEL.submitted}</option>
              <option value="expired">{ATTEMPT_STATUS_LABEL.expired}</option>
            </NativeSelect>
          )}
        </Field>
      </FilterBar>

      {list.isError ? (
        <ErrorState message={ADMIN_FEEDBACK.loadFailed("results")} error={list.error} onRetry={() => list.refetch()} retrying={list.isRefetching} />
      ) : null}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Section aria-labelledby="res-dist" busy={list.isPending}>
          <SectionHeader id="res-dist" title="Score distribution" meta={`Based on ${scores.length} loaded ${scores.length === 1 ? "attempt" : "attempts"}`} />
          {list.isPending ? (
            <Skeleton className="h-56 w-full" />
          ) : scores.length === 0 ? (
            <EmptyState>No scored attempts yet.</EmptyState>
          ) : (
            <>
              <ScoreChart data={bins} />
              <Details label="Show as a table" openLabel="Hide table" className="mt-2 text-sm">
                <Table>
                  <TableCaption>Attempts per score range</TableCaption>
                  <TableHeader className={thead}>
                    <TableRow>
                      <TableHead scope="col">Score range (%)</TableHead>
                      <TableHead scope="col" className="text-right">Attempts</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {bins.map((b) => (
                      <TableRow key={b.bin}>
                        <TableHead scope="row" className="font-normal text-ink">{b.bin}</TableHead>
                        <TableCell className="text-right">{b.count}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Details>
            </>
          )}
        </Section>
        <Section aria-labelledby="res-summary" busy={list.isPending}>
          <SectionHeader id="res-summary" title="Summary" />
          {list.isPending ? (
            <SkeletonRows rows={3} />
          ) : (
            <StatList
              items={[
                { label: "Attempts loaded", value: `${list.items.length}${list.hasNextPage ? "+" : ""}` },
                { label: "Average score", value: pct(mean) },
                ...(graded ? [{ label: STATUS.passed, value: `${passed} of ${graded}`, hint: pct((passed / graded) * 100) }] : []),
              ]}
            />
          )}
        </Section>
      </div>

      <TableFrame>
        {list.isPending ? (
          <div className="p-4">
            <SkeletonRows rows={5} />
          </div>
        ) : list.items.length === 0 ? (
          <div className="p-4">
            <EmptyState>No attempts with this status yet.</EmptyState>
          </div>
        ) : (
          <Table>
            <TableCaption>Attempts for {title ?? "this exam"}</TableCaption>
            <TableHeader className={thead}>
              <TableRow>
                <TableHead scope="col">Learner</TableHead>
                <TableHead scope="col" className="text-right">Score</TableHead>
                <TableHead scope="col" className={wideCell}>Result</TableHead>
                <TableHead scope="col" className="hidden text-right lg:table-cell">Answered</TableHead>
                <TableHead scope="col" className={wideCell}>Submitted</TableHead>
                <TableHead scope="col"><span className="sr-only">Detail</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.items.map((a) => (
                <TableRow key={a.id}>
                  <TableHead scope="row" className="font-normal text-ink">
                    <Link href={`/admin/users/${a.user.id}`} className="link">{a.user.display_name}</Link>
                    <span className="hidden text-xs text-ink-3 md:block">{a.user.email}</span>
                    <PhoneMeta>
                      {a.passed == null ? "No pass mark" : a.passed ? STATUS.passed : STATUS.needsImprovement}
                      {a.submitted_at ? ` · ${longDate(a.submitted_at)}` : ""}
                    </PhoneMeta>
                  </TableHead>
                  <TableCell className="text-right font-semibold">{pct(a.score_pct)}</TableCell>
                  <TableCell className={wideCell}>
                    {a.passed == null ? (
                      <span className="text-ink-3">No pass mark</span>
                    ) : a.passed ? (
                      <StatusTag tone="success">{STATUS.passed}</StatusTag>
                    ) : (
                      <StatusTag tone="warning">{STATUS.needsImprovement}</StatusTag>
                    )}
                  </TableCell>
                  <TableCell className="hidden text-right whitespace-nowrap lg:table-cell">{a.answered} of {a.total}</TableCell>
                  <TableCell className={`whitespace-nowrap ${wideCell}`}>
                    {a.submitted_at ? `${longDate(a.submitted_at)}, ${clockTime(a.submitted_at)}` : "–"}
                  </TableCell>
                  <TableCell>
                    <Link href={`/admin/attempts/${a.id}`} className="link text-sm" aria-label={`Open attempt by ${a.user.display_name}`}>
                      Open
                    </Link>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </TableFrame>
      {list.items.length ? (
        <LoadMore hasMore={Boolean(list.hasNextPage)} loading={list.isFetchingNextPage} onLoad={() => list.fetchNextPage()} shown={list.items.length} noun="attempts" />
      ) : null}
    </AdminPage>
  );
}
