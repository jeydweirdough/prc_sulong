"use client";

import Link from "next/link";
import { Award, Check, ChevronRight, Gift, Lock, Trophy } from "lucide-react";
import { Content } from "@/shared/components/app-shell";
import { MESSAGES, STATUS, TERMS } from "@/shared/content";
import { num, xp } from "@/shared/lib/format";
import { cn } from "@/shared/lib/utils";
import { CollapsibleSection } from "@/shared/ui/disclosure";
import { Tile } from "@/shared/ui/kit";
import { PageHeader, Section } from "@/shared/ui/section";
import { SkeletonRows } from "@/shared/ui/skeleton";
import { StatusTag } from "@/shared/ui/status-tag";
import { EmptyState, ErrorState } from "@/shared/ui/states";
import { useProgressDetail } from "@/features/progress/api/progress";
import { useRewards } from "../api/rewards";
import { ProgressSummary, ProgressSummarySkeleton } from "./progress-summary";

/**
 * B16 Rewards: level and streak up front; the rank ladder and unlockables are closed cards whose
 * summary says where you stand. XP is recognition, not readiness.
 */
export function RewardsScreen() {
  const progress = useProgressDetail();
  const rewards = useRewards();
  const p = progress.data;
  const nextRank = p?.ranks.find((r) => !r.reached);
  const ladderSummary = p
    ? nextRank
      ? `${p.rank.name} now · ${num(Math.max(0, nextRank.min_xp - p.total_xp))} XP to ${nextRank.name}`
      : `${p.rank.name} · top rank reached`
    : undefined;
  const unlocked = rewards.data?.filter((r) => r.unlocked).length ?? 0;
  const nextReward = rewards.data?.find((r) => !r.unlocked);
  const rewardsSummary = rewards.data
    ? `${unlocked} of ${rewards.data.length} unlocked${nextReward ? ` · next: ${nextReward.name}` : ""}`
    : undefined;

  return (
    <Content>
      <PageHeader title={TERMS.rewards} message={MESSAGES.rewards} />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2 xl:items-start xl:gap-5">
        <div className="flex flex-col gap-4 xl:gap-5">
          {p ? (
            <ProgressSummary progress={p} />
          ) : progress.isError ? (
            <Section aria-label={TERMS.yourProgress}>
              <ErrorState
                message="We couldn't load your progress."
                error={progress.error}
                onRetry={() => void progress.refetch()}
                retrying={progress.isRefetching}
              />
            </Section>
          ) : (
            <ProgressSummarySkeleton />
          )}

          <CollapsibleSection
            title="Rank Ladder"
            meta={p ? `${xp(p.total_xp)} total` : undefined}
            summary={ladderSummary}
            rememberKey="rewards.ladder"
          >
            {p ? (
              <>
                {nextRank ? (
                  <p className="-mt-1.5 mb-2 text-sm text-ink-2">
                    <span className="measure text-ink">{num(Math.max(0, nextRank.min_xp - p.total_xp))}</span> XP to {nextRank.name}.
                  </p>
                ) : (
                  <p className="-mt-1.5 mb-2 text-sm text-ink-2">You have reached the top rank.</p>
                )}
                <ol className="divide-y divide-line">
                  {p.ranks.map((r) => {
                    const current = r.name === p.rank.name;
                    return (
                      <li
                        key={r.name}
                        className={cn("flex min-h-14 items-center gap-3 py-2", current && "-mx-2 bg-primary-soft px-2")}
                      >
                        <Tile icon={r.reached ? Check : Lock} tone={r.reached ? "solid" : "neutral"} size="sm" round />
                        <span className="min-w-0 flex-1">
                          <span className={cn("block text-[0.9375rem] leading-snug", current ? "font-bold" : "font-semibold")}>{r.name}</span>
                          <span className="tnum block text-xs text-ink-3">{xp(r.min_xp)}</span>
                        </span>
                        <span className="text-right">
                          {current ? (
                            <StatusTag tone="primary" icon={null}>
                              Current
                            </StatusTag>
                          ) : r.reached ? (
                            <StatusTag tone="success">Reached</StatusTag>
                          ) : (
                            <StatusTag tone="neutral" icon={Lock}>
                              {STATUS.locked}
                            </StatusTag>
                          )}
                        </span>
                      </li>
                    );
                  })}
                </ol>
              </>
            ) : progress.isError ? (
              <ErrorState message="We couldn't load the rank ladder." error={progress.error} onRetry={() => void progress.refetch()} />
            ) : (
              <SkeletonRows rows={5} />
            )}
          </CollapsibleSection>
        </div>

        <div className="flex flex-col gap-4 xl:gap-5">
          <CollapsibleSection title="Unlockables" summary={rewardsSummary} rememberKey="rewards.unlockables">
            {rewards.data ? (
              rewards.data.length ? (
                <ul className="divide-y divide-line">
                  {rewards.data.map((r) => (
                    <li key={r.id} className="flex items-start gap-3 py-3.5">
                      <Tile icon={r.unlocked ? Gift : Lock} tone={r.unlocked ? "primary" : "neutral"} round />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[0.9375rem] leading-snug font-semibold">{r.name}</span>
                        <span className="block text-sm text-ink-2">{r.description}</span>
                        {!r.unlocked ? (
                          <span className="mt-0.5 block text-xs text-ink-3">Requirement: {r.requirement}</span>
                        ) : null}
                      </span>
                      {r.unlocked ? (
                        <StatusTag tone="success">{STATUS.unlocked}</StatusTag>
                      ) : (
                        <StatusTag tone="neutral" icon={Lock}>
                          {STATUS.locked}
                        </StatusTag>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState>Rewards you can unlock will appear here.</EmptyState>
              )
            ) : rewards.isError ? (
              <ErrorState
                message="We couldn't load your rewards."
                error={rewards.error}
                onRetry={() => void rewards.refetch()}
                retrying={rewards.isRefetching}
              />
            ) : (
              <SkeletonRows rows={4} />
            )}
          </CollapsibleSection>

          <Section aria-label="More recognition" className="py-1">
            <ul className="divide-y divide-line">
              {[
                { href: "/rewards/achievements", icon: Award, title: TERMS.achievements, sub: "Milestones you have earned and how to earn the rest." },
                { href: "/rewards/leaderboard", icon: Trophy, title: TERMS.leaderboard, sub: "Optional. Off unless you turn it on." },
              ].map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="group flex min-h-16 items-center gap-3 py-3 no-underline">
                    <Tile icon={l.icon} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[0.9375rem] font-semibold group-hover:underline">{l.title}</span>
                      <span className="block text-xs text-ink-2">{l.sub}</span>
                    </span>
                    <ChevronRight aria-hidden className="size-5 text-ink-3" />
                  </Link>
                </li>
              ))}
            </ul>
          </Section>
        </div>
      </div>
    </Content>
  );
}
