"use client";

import { Suspense } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { GoalPeriod } from "@sulong/contracts";
import { Content } from "@/shared/components/app-shell";
import { MESSAGES, TERMS } from "@/shared/content";
import { num } from "@/shared/lib/format";
import { PageHeader, Section, SectionHeader } from "@/shared/ui/section";
import { Skeleton } from "@/shared/ui/skeleton";
import { EmptyState, ErrorState } from "@/shared/ui/states";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/ui/tabs";
import { useGoals } from "../api/progress";
import { GoalList, goalsMeta } from "./goal-list";

function GoalsPanel({ period }: { period: GoalPeriod }) {
  const { data, isPending, isError, error, refetch, isRefetching } = useGoals(period);
  const title = period === "daily" ? TERMS.dailyGoals : TERMS.weeklyGoals;
  const allDone = data && data.length > 0 && data.every((g) => g.completed);
  const meta = data
    ? period === "daily"
      ? goalsMeta(data)
      : allDone
        ? "All done this week"
        : `${data.filter((g) => g.completed).length} of ${data.length} done`
    : undefined;
  return (
    <Section aria-labelledby={`goals-${period}-h`} busy={isPending}>
      <SectionHeader id={`goals-${period}-h`} title={title} meta={meta} />
      {isPending ? (
        <div className="divide-y divide-line">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex min-h-16 items-center gap-3 py-3">
              <Skeleton className="size-9" />
              <Skeleton className="h-3.5 w-2/3" />
            </div>
          ))}
        </div>
      ) : isError && !data ? (
        <ErrorState
          message={`We couldn't load your ${title.toLowerCase()}.`}
          error={error}
          onRetry={() => void refetch()}
          retrying={isRefetching}
        />
      ) : data && data.length ? (
        <>
          <GoalList goals={data} />
          {allDone ? (
            <p className="mt-2.5 text-sm text-ink-2">
              {num(data.reduce((s, g) => s + g.xp, 0))} XP earned. New goals start{" "}
              {period === "daily" ? "at midnight" : "on Monday"}.
            </p>
          ) : null}
        </>
      ) : (
        <EmptyState>
          {period === "daily" ? "Daily Goals appear here each morning." : "Weekly Goals appear here each Monday."}
        </EmptyState>
      )}
    </Section>
  );
}

/** Segmented pill tabs: the active one is lifted onto white and bolded, not just coloured. */
const segment =
  "mb-0 min-h-11 flex-1 border-0 px-3 data-[state=active]:bg-surface sm:flex-1";

function GoalsTabs() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const tab = params.get("period") === "week" ? "week" : "day";
  return (
    <Tabs value={tab} onValueChange={(v) => router.replace(`${pathname}?period=${v}`, { scroll: false })}>
      <TabsList aria-label="Goal period" className="w-full gap-1 border-0 bg-surface-2 p-1 sm:w-full">
        <TabsTrigger value="day" className={segment}>
          {TERMS.dailyGoals}
        </TabsTrigger>
        <TabsTrigger value="week" className={segment}>
          {TERMS.weeklyGoals}
        </TabsTrigger>
      </TabsList>
      <TabsContent value="day">
        <GoalsPanel period="daily" />
      </TabsContent>
      <TabsContent value="week">
        <GoalsPanel period="weekly" />
      </TabsContent>
    </Tabs>
  );
}

/** B12 / B13 Goals: Daily and Weekly as tabs, synced to ?period=day|week. */
export function GoalsScreen() {
  return (
    <Content wide={false}>
      <PageHeader title="Goals" message={MESSAGES.dailyGoals} />
      <Suspense fallback={<Skeleton className="h-12 w-64" />}>
        <GoalsTabs />
      </Suspense>
      <p className="text-xs text-ink-3">Goals reward steady study. Rest days never cost you anything.</p>
    </Content>
  );
}
