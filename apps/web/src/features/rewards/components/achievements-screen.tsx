"use client";

import { Award, Check, Lock } from "lucide-react";
import type { Achievement } from "@sulong/contracts";
import { Content } from "@/shared/components/app-shell";
import { MESSAGES, STATUS, TERMS } from "@/shared/content";
import { longDate } from "@/shared/lib/format";
import { cn } from "@/shared/lib/utils";
import { ShowMore } from "@/shared/ui/disclosure";
import { PageHeader, Section, SectionHeader } from "@/shared/ui/section";
import { SkeletonRows } from "@/shared/ui/skeleton";
import { StatusTag } from "@/shared/ui/status-tag";
import { EmptyState, ErrorState } from "@/shared/ui/states";
import { useAchievements } from "../api/rewards";

function AchievementTile({ a }: { a: Achievement }) {
  const earned = a.earned_at != null;
  return (
    <li className={cn("card flex flex-col items-center gap-2 px-3 pt-4 pb-3.5 text-center")}>
      <span
        aria-hidden
        className={cn(
          "relative grid size-16 place-items-center",
          earned ? "bg-primary-soft text-primary" : "bg-surface-2 text-ink-3",
        )}
      >
        {earned ? <Award className="size-7" strokeWidth={2} /> : <Lock className="size-6" strokeWidth={2} />}
        {earned ? (
          <span className="absolute -right-0.5 -bottom-0.5 grid size-6 place-items-center border-2 border-surface bg-primary text-primary-ink">
            <Check className="size-3.5" strokeWidth={3} />
          </span>
        ) : null}
      </span>
      <span className={cn("text-[0.9375rem] leading-snug font-semibold", !earned && "text-ink-2")}>{a.name}</span>
      <span className="text-xs text-ink-2">{a.description}</span>
      <span className="mt-auto flex flex-col items-center gap-1.5 pt-1">
        {earned ? (
          <StatusTag tone="success">{STATUS.earned}</StatusTag>
        ) : (
          <StatusTag tone="neutral" icon={Lock}>
            {STATUS.locked}
          </StatusTag>
        )}
        <span className="text-2xs text-ink-3">{earned ? `Earned ${longDate(a.earned_at!)}` : `Requirement: ${a.requirement}`}</span>
      </span>
    </li>
  );
}

/** B14 Achievements. Locked items always show their requirement: nothing hidden, nothing random. */
export function AchievementsScreen() {
  const { data, isPending, isError, error, refetch, isRefetching } = useAchievements();
  const earned = data?.filter((a) => a.earned_at) ?? [];
  const locked = data?.filter((a) => !a.earned_at) ?? [];
  return (
    <Content wide={false}>
      <PageHeader title={TERMS.achievements} message={MESSAGES.achievements} />
      {isPending ? (
        <Section busy aria-label="Loading achievements">
          <SkeletonRows rows={5} />
        </Section>
      ) : isError && !data ? (
        <Section aria-label={TERMS.achievements}>
          <ErrorState
            message="We couldn't load your achievements."
            error={error}
            onRetry={() => void refetch()}
            retrying={isRefetching}
          />
        </Section>
      ) : (
        <>
          <section aria-labelledby="earned-h">
            <SectionHeader id="earned-h" title="Earned" meta={`${earned.length} of ${data?.length ?? 0}`} />
            {earned.length ? (
              <ShowMore
                items={earned}
                initial={4}
                className="grid grid-cols-2 gap-3"
                render={(a) => <AchievementTile key={a.id} a={a} />}
              />
            ) : (
              <EmptyState className="card p-4">Finish your first exam to earn your first achievement.</EmptyState>
            )}
          </section>
          {locked.length ? (
            <section aria-labelledby="locked-h">
              <SectionHeader id="locked-h" title="Still to Earn" />
              <ShowMore
                items={locked}
                initial={4}
                className="grid grid-cols-2 gap-3"
                render={(a) => <AchievementTile key={a.id} a={a} />}
              />
            </section>
          ) : null}
        </>
      )}
    </Content>
  );
}
