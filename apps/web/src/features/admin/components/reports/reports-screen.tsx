"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import type { AdminReports, ExamMode } from "@sulong/contracts";
import { useAdminQuery, useSubjects } from "@/features/admin/api/admin";
import { AdminPage, FilterBar, StatList, thead } from "@/features/admin/components/common";
import { qk } from "@/shared/lib/query";
import { calendarDate, num, pct } from "@/shared/lib/format";
import { Field, NativeSelect, TextInput } from "@/shared/ui/field";
import { ProgressBar } from "@/shared/ui/progress-bar";
import { CollapsibleSection, Details } from "@/shared/ui/disclosure";
import { Section, SectionHeader } from "@/shared/ui/section";
import { Skeleton, SkeletonRows } from "@/shared/ui/skeleton";
import { EmptyState, ErrorState } from "@/shared/ui/states";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";
import { ADMIN_FEEDBACK, ADMIN_TERMS, MODE_LABEL, SUBJECT_KIND_LABEL } from "@/shared/content";

/** Recharts ships only with screens that chart. The chart is decorative; each has a data table. */
const BarChartView = dynamic(() => import("@/features/admin/components/exams/score-chart"), {
  ssr: false,
  loading: () => <Skeleton className="h-56 w-full" />,
});

/** A disclosure holding the accessible table version of a chart. */
function DataTable({ caption, children }: { caption: string; children: React.ReactNode }) {
  return (
    <Details label="Show data table" openLabel="Hide data table" className="mt-2">
      <Table>
        <TableCaption>{caption}</TableCaption>
        {children}
      </Table>
    </Details>
  );
}

/** C20 Reports & Analytics: aggregates computed by the API (`GET /admin/reports`) over finished attempts. */
export function ReportsScreen() {
  const [from, setFrom] = React.useState("");
  const [to, setTo] = React.useState("");
  const [subjectId, setSubjectId] = React.useState("");
  const rangeValid = !from || !to || from <= to;
  const query = { from: rangeValid ? from : "", to: rangeValid ? to : "", subject_id: subjectId };
  const subjects = useSubjects();
  const r = useAdminQuery<AdminReports>(qk.admin.reports(query), "/admin/reports", { query });
  const d = r.data;
  const subjectName = subjects.data?.find((s) => s.id === subjectId)?.name;

  const totals = React.useMemo(() => {
    if (!d) return null;
    const attempts = d.attempts_by_day.reduce((s, x) => s + x.count, 0);
    const scored = d.attempts_by_day.filter((x) => x.avg_score != null && x.count > 0);
    const weighted = scored.reduce((s, x) => s + (x.avg_score ?? 0) * x.count, 0);
    const scoredCount = scored.reduce((s, x) => s + x.count, 0);
    const activeDays = d.attempts_by_day.filter((x) => x.count > 0).length;
    return { attempts, avg: scoredCount ? weighted / scoredCount : null, activeDays, days: d.attempts_by_day.length };
  }, [d]);

  const passSummary = d
    ? d.pass_rate_by_mode
        .filter((m) => m.attempts > 0)
        .map((m) => `${MODE_LABEL[m.mode as ExamMode] ?? m.mode} ${pct((m.passed / m.attempts) * 100)}`)
        .join(" · ") || "No graded attempts"
    : undefined;
  const weakest = d ? [...d.subject_accuracy].sort((a, b) => a.accuracy_pct - b.accuracy_pct)[0] : undefined;
  const subjectSummary = d
    ? weakest
      ? `${d.subject_accuracy.length} subjects · lowest: ${weakest.subject} ${pct(weakest.accuracy_pct)}`
      : "No answers in this period"
    : undefined;

  return (
    <AdminPage
      title={ADMIN_TERMS.reports}
      description="Finished attempts in the chosen period, computed by the server. Dates are Philippine time; the default is the last 30 days."
    >
      <FilterBar
        label="Report period and subject"
        activeCount={[from, to, subjectId].filter(Boolean).length}
        onReset={from || to || subjectId ? () => (setFrom(""), setTo(""), setSubjectId("")) : undefined}
      >
        <Field id="rp-from" label="From" optional>
          {(p) => <TextInput {...p} type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} />}
        </Field>
        <Field id="rp-to" label="To" optional error={rangeValid ? null : "The end date must be on or after the start date."}>
          {(p) => <TextInput {...p} type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />}
        </Field>
        <Field id="rp-subject" label="Subject">
          {(p) => (
            <NativeSelect {...p} value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
              <option value="">All subjects</option>
              {subjects.data?.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
      </FilterBar>

      {r.isPending ? (
        <Section busy>
          <SkeletonRows rows={6} />
        </Section>
      ) : r.isError || !d || !totals ? (
        <Section>
          <ErrorState message={ADMIN_FEEDBACK.loadFailed("reports")} error={r.error} onRetry={() => r.refetch()} retrying={r.isRefetching} />
        </Section>
      ) : (
        <>
          <Section aria-labelledby="rp-summary">
            <SectionHeader
              id="rp-summary"
              title="Summary"
              meta={`${calendarDate(d.from)} to ${calendarDate(d.to)}${subjectName ? ` · ${subjectName}` : ""}`}
            />
            <StatList
              items={[
                { label: "Finished attempts", value: num(totals.attempts) },
                { label: "Average score", value: totals.avg == null ? "–" : pct(totals.avg) },
                { label: "Days with attempts", value: `${num(totals.activeDays)} of ${num(totals.days)}` },
              ]}
            />
          </Section>

          <div className="grid gap-5 lg:grid-cols-2">
            <Section aria-labelledby="rp-days">
              <SectionHeader id="rp-days" title="Attempts by day" />
              {totals.attempts === 0 ? (
                <EmptyState>No finished attempts in this period.</EmptyState>
              ) : (
                <>
                  <BarChartView data={d.attempts_by_day.map((x) => ({ bin: calendarDate(x.date), count: x.count }))} />
                  <DataTable caption="Finished attempts and average score per day">
                    <TableHeader className={thead}>
                      <TableRow>
                        <TableHead scope="col">Date</TableHead>
                        <TableHead scope="col" className="text-right">Attempts</TableHead>
                        <TableHead scope="col" className="text-right">Average score</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {d.attempts_by_day.map((x) => (
                        <TableRow key={x.date}>
                          <TableHead scope="row" className="font-normal text-ink">{calendarDate(x.date)}</TableHead>
                          <TableCell className="text-right">{num(x.count)}</TableCell>
                          <TableCell className="text-right">{x.avg_score == null ? "–" : pct(x.avg_score)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </DataTable>
                </>
              )}
            </Section>

            <Section aria-labelledby="rp-dist">
              <SectionHeader id="rp-dist" title="Score distribution" />
              {d.score_distribution.every((b) => b.count === 0) ? (
                <EmptyState>No scored attempts in this period.</EmptyState>
              ) : (
                <>
                  <BarChartView data={d.score_distribution.map((b) => ({ bin: b.bucket, count: b.count }))} />
                  <DataTable caption="Finished attempts per score range (%)">
                    <TableHeader className={thead}>
                      <TableRow>
                        <TableHead scope="col">Score (%)</TableHead>
                        <TableHead scope="col" className="text-right">Attempts</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {d.score_distribution.map((b) => (
                        <TableRow key={b.bucket}>
                          <TableHead scope="row" className="font-normal text-ink">{b.bucket}</TableHead>
                          <TableCell className="text-right">{num(b.count)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </DataTable>
                </>
              )}
            </Section>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <CollapsibleSection
              title="Pass rate by mode"
              meta="Graded modes only"
              rememberKey="admin.reports.pass"
              bodyClassName="px-0 pb-0 md:px-0 md:pb-0"
              summary={passSummary}
            >
              <Table>
                <TableCaption>Passed attempts out of finished attempts, by exam mode</TableCaption>
                <TableHeader className={thead}>
                  <TableRow>
                    <TableHead scope="col">Mode</TableHead>
                    <TableHead scope="col" className="text-right">Passed</TableHead>
                    <TableHead scope="col" className="w-[40%]">Pass rate</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {d.pass_rate_by_mode.map((m) => {
                    const rate = m.attempts ? (m.passed / m.attempts) * 100 : null;
                    return (
                      <TableRow key={m.mode}>
                        <TableHead scope="row" className="font-normal text-ink">{MODE_LABEL[m.mode as ExamMode] ?? m.mode}</TableHead>
                        <TableCell className="text-right">
                          {num(m.passed)} of {num(m.attempts)}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <span className="tnum w-10 shrink-0 text-right">{rate == null ? "–" : pct(rate)}</span>
                            <ProgressBar value={rate ?? 0} max={100} size="sm" />
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CollapsibleSection>

            <CollapsibleSection
              title="Subject accuracy"
              rememberKey="admin.reports.subjects"
              bodyClassName="px-0 pb-0 md:px-0 md:pb-0"
              summary={subjectSummary}
            >
              {d.subject_accuracy.length === 0 ? (
                <div className="px-4 pb-4 md:px-5">
                  <EmptyState>No answers in this period.</EmptyState>
                </div>
              ) : (
                <Table>
                  <TableCaption>Correct answers as a share of answers, per subject</TableCaption>
                  <TableHeader className={thead}>
                    <TableRow>
                      <TableHead scope="col">Subject</TableHead>
                      <TableHead scope="col" className="text-right">Answers</TableHead>
                      <TableHead scope="col" className="w-[40%]">Accuracy</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {d.subject_accuracy.map((s) => (
                      <TableRow key={s.subject}>
                        <TableHead scope="row" className="font-normal text-ink">
                          {s.subject}
                          <span className="block text-xs text-ink-3">{SUBJECT_KIND_LABEL[s.kind] ?? s.kind}</span>
                        </TableHead>
                        <TableCell className="text-right">{num(s.answers)}</TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <span className="tnum w-10 shrink-0 text-right">{pct(s.accuracy_pct)}</span>
                            <ProgressBar value={s.accuracy_pct} max={100} size="sm" />
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CollapsibleSection>
          </div>
        </>
      )}
    </AdminPage>
  );
}
