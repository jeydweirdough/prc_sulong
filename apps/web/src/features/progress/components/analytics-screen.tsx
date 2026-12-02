"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { CheckCircle2, ChevronRight, History, Target, Timer, Trophy } from "lucide-react";
import { useProfile } from "@/features/profile/api/profile";
import { Content } from "@/shared/components/app-shell";
import { LEVEL_LABEL, MESSAGES, READINESS_DISCLAIMER, TERMS } from "@/shared/content";
import { calendarDate, pct } from "@/shared/lib/format";
import { textLinkClass } from "@/shared/ui/button";
import { cn } from "@/shared/lib/utils";
import { CollapsibleSection, ShowMore } from "@/shared/ui/disclosure";
import { Pill, SoftBar, StatChip, Tile, smallButton } from "@/shared/ui/kit";
import { PageHeader, Section, SectionHeader } from "@/shared/ui/section";
import { Skeleton, SkeletonRows } from "@/shared/ui/skeleton";
import { EmptyState, ErrorState } from "@/shared/ui/states";
import { useAnalytics } from "../api/progress";
import { ReadinessEstimate } from "./readiness-estimate";

const TrendChart = dynamic(() => import("./trend-chart"), {
  ssr: false,
  loading: () => <Skeleton className="h-56 w-full" />,
});

function MasteryRow({ name, sub, accuracy, answered }: { name: string; sub?: string; accuracy: number; answered: number }) {
  return (
    <li className="py-3">
      <div className="mb-2 flex items-start gap-3">
        <Tile size="sm">{name.charAt(0)}</Tile>
        <span className="min-w-0 flex-1">
          <span className="block text-[0.9375rem] leading-snug font-semibold">{name}</span>
          <span className="block text-xs text-ink-3">
            {sub ? `${sub} · ` : null}
            <span className="tnum">{answered}</span> answered
          </span>
        </span>
        <span className="tnum text-[0.9375rem] font-semibold">{pct(accuracy)}</span>
      </div>
      <SoftBar
        segments={[
          { value: accuracy, tone: "success" },
          { value: 100 - accuracy, tone: "warning" },
        ]}
        max={100}
        label={`${pct(accuracy)} accuracy`}
      />
    </li>
  );
}

/**
 * B17 Performance Analytics. Readiness and the weakest subjects/topics lead; trend, habits and bests
 * are closed cards with a one-line summary. Readiness is an estimate with its evidence; XP is not shown here.
 */
export function AnalyticsScreen() {
  const { data, isPending, isError, error, refetch, isRefetching } = useAnalytics();
  const { data: profile } = useProfile();
  const failed = isError && !data;
  const retry = () => void refetch();
  const track = profile?.level
    ? `${LEVEL_LABEL[profile.level]}${profile.specialization ? ` · ${profile.specialization.name}` : ""}`
    : undefined;
  const err = (what: string) => (
    <ErrorState message={`We couldn't load your ${what}.`} error={error} onRetry={retry} retrying={isRefetching} />
  );
  const topics = data ? [...data.topics].sort((a, b) => a.accuracy_pct - b.accuracy_pct) : [];
  const trend = data?.trend ?? [];
  const trendSummary = data
    ? trend.length >= 2
      ? `${pct(trend[0].score_pct)} → ${pct(trend[trend.length - 1].score_pct)} weekly average`
      : "Appears after two weeks of exams"
    : undefined;
  const habitsSummary = data
    ? `${pct(data.completion_rate)} of exams finished${data.avg_seconds_per_question ? ` · ${Math.round(data.avg_seconds_per_question)}s per question` : ""}`
    : undefined;
  const best = data?.personal_bests[0];
  const bestsSummary = data ? (best ? `Best: ${pct(best.score_pct)} on ${best.exam_title}` : "Your best scores will appear here") : undefined;

  return (
    <Content>
      <PageHeader title={TERMS.analytics} message={MESSAGES.progress} />
      <nav aria-label="Progress sections" className="flex flex-wrap gap-2">
        <Link href="/progress/history" className={cn(smallButton("soft"), "h-11 px-4 text-sm after:hidden")}>
          <History aria-hidden />
          {TERMS.examHistory}
        </Link>
        <Link href="/progress/goals" className={cn(smallButton("soft"), "h-11 px-4 text-sm after:hidden")}>
          <Target aria-hidden />
          Goals
        </Link>
      </nav>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] xl:items-start xl:gap-5">
        <div className="flex flex-col gap-4 xl:gap-5">
          <Section aria-labelledby="readiness-h" busy={isPending}>
            <SectionHeader id="readiness-h" title={TERMS.examReadiness} className={track ? "mb-0" : undefined} />
            {track ? <p className="label mb-1">{track}</p> : null}
            {data ? (
              <ReadinessEstimate
                readiness={data.readiness}
                showParts
                lockedLink={{ href: "/exams/mock-board", label: "Browse Mock Board Exams" }}
              />
            ) : failed ? (
              err("readiness estimate")
            ) : (
              <>
                <Skeleton className="h-7 w-2/5" />
                <Skeleton className="mt-6 mb-8 h-3" />
                <Skeleton className="h-24" />
              </>
            )}
            <p className="mt-3 border-t border-line pt-3 text-xs text-ink-2">{READINESS_DISCLAIMER}</p>
          </Section>

          <CollapsibleSection title="Score Trend" summary={trendSummary} rememberKey="progress.trend">
            {data ? (
              data.trend.length >= 2 ? (
                <>
                  <TrendChart data={data.trend} passingMark={data.readiness.passing_mark} />
                  <table className="sr-only">
                    <caption>Score trend by week</caption>
                    <thead>
                      <tr>
                        <th scope="col">Week of</th>
                        <th scope="col">Score</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.trend.map((t) => (
                        <tr key={t.date}>
                          <td>{calendarDate(t.date)}</td>
                          <td>{pct(t.score_pct)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <p className="mt-2 text-sm text-ink-2">
                    From {pct(data.trend[0].score_pct)} on {calendarDate(data.trend[0].date)} to{" "}
                    {pct(data.trend[data.trend.length - 1].score_pct)} on{" "}
                    {calendarDate(data.trend[data.trend.length - 1].date)}.
                  </p>
                </>
              ) : (
                <EmptyState>Your score trend appears after two weeks of exams.</EmptyState>
              )
            ) : failed ? (
              err("score trend")
            ) : (
              <Skeleton className="h-56 w-full" />
            )}
          </CollapsibleSection>
        </div>

        <div className="flex flex-col gap-4 xl:gap-5">
          <Section aria-labelledby="subjects-h" busy={isPending}>
            <SectionHeader id="subjects-h" title="Subject Mastery" />
            {data ? (
              data.subjects.length ? (
                <div className="flex flex-col">
                  <ShowMore
                    items={data.subjects}
                    initial={3}
                    className="divide-y divide-line"
                    render={(s) => <MasteryRow key={s.subject} name={s.subject} accuracy={s.accuracy_pct} answered={s.answered} />}
                  />
                </div>
              ) : (
                <EmptyState>Subject accuracy appears after your first exam.</EmptyState>
              )
            ) : failed ? (
              err("subject mastery")
            ) : (
              <SkeletonRows rows={3} />
            )}
          </Section>

          <Section aria-labelledby="topics-h" busy={isPending}>
            <SectionHeader
              id="topics-h"
              title="Topic Mastery"
              meta={topics.length ? "weakest first" : undefined}
              action={topics.length ? { href: "/exams/review", label: TERMS.review } : undefined}
            />
            {data ? (
              topics.length ? (
                <div className="flex flex-col">
                  <ShowMore
                    items={topics}
                    initial={3}
                    className="divide-y divide-line"
                    render={(t) => (
                      <MasteryRow
                        key={`${t.subject}-${t.topic}`}
                        name={t.topic}
                        sub={t.subject}
                        accuracy={t.accuracy_pct}
                        answered={t.answered}
                      />
                    )}
                  />
                </div>
              ) : (
                <EmptyState>Topics to strengthen appear after your first exam.</EmptyState>
              )
            ) : failed ? (
              err("topic mastery")
            ) : (
              <SkeletonRows rows={4} />
            )}
          </Section>

          <CollapsibleSection title="Study Habits" summary={habitsSummary} rememberKey="progress.habits">
            {data ? (
              <div className="grid grid-cols-2 gap-2.5">
                <StatChip icon={CheckCircle2} label="Completion rate" value={pct(data.completion_rate)} note="exams finished" />
                <StatChip
                  icon={Timer}
                  label="Time per question"
                  value={data.avg_seconds_per_question ? `${Math.round(data.avg_seconds_per_question)}s` : "–"}
                  note="average"
                />
              </div>
            ) : failed ? (
              err("study habits")
            ) : (
              <Skeleton className="h-14" />
            )}
          </CollapsibleSection>

          <CollapsibleSection title="Personal Bests" summary={bestsSummary} rememberKey="progress.bests">
            {data ? (
              data.personal_bests.length ? (
                <div className="flex flex-col">
                  <ShowMore
                    items={data.personal_bests}
                    initial={3}
                    className="divide-y divide-line"
                    render={(b) => (
                    <li key={`${b.exam_title}-${b.date}`} className="flex min-h-16 items-center gap-3 py-2.5">
                      <Tile icon={Trophy} size="sm" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[0.9375rem] leading-snug font-semibold">{b.exam_title}</span>
                        <span className="block text-xs text-ink-3">{calendarDate(b.date)}</span>
                      </span>
                      <Pill tone="primary">{pct(b.score_pct)}</Pill>
                    </li>
                    )}
                  />
                </div>
              ) : (
                <EmptyState>Your best scores will appear here.</EmptyState>
              )
            ) : failed ? (
              err("personal bests")
            ) : (
              <SkeletonRows rows={2} />
            )}
            <Link href="/progress/history" className={`${textLinkClass} mt-1`}>
              {TERMS.examHistory}
              <ChevronRight aria-hidden className="size-4" />
            </Link>
          </CollapsibleSection>
        </div>
      </div>
    </Content>
  );
}
