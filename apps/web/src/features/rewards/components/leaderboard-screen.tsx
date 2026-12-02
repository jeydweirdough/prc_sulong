"use client";

import { useId } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { toUpdate, useProfile, useUpdateProfile } from "@/features/profile/api/profile";
import { Content } from "@/shared/components/app-shell";
import { LEARNER_DISCLOSURE, MESSAGES, REASONS, TERMS } from "@/shared/content";
import { isApiError } from "@/shared/lib/api";
import { useOnline } from "@/shared/lib/connectivity";
import { num } from "@/shared/lib/format";
import { qk } from "@/shared/lib/query";
import { Button } from "@/shared/ui/button";
import { Details, MoreActions, ShowMore } from "@/shared/ui/disclosure";
import { FormError } from "@/shared/ui/field";
import { PageHeader, Section, SectionHeader } from "@/shared/ui/section";
import { Skeleton, SkeletonRows } from "@/shared/ui/skeleton";
import { StatusTag } from "@/shared/ui/status-tag";
import { DisabledReason, EmptyState, ErrorState } from "@/shared/ui/states";
import { cn } from "@/shared/lib/utils";
import { Tile } from "@/shared/ui/kit";
import { LogOut, Settings, Trophy } from "lucide-react";
import { useLeaderboard } from "../api/rewards";

/** Up to two initials for the avatar circle ("Maria Santos" -> "MS"). */
function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
}

type Entry = NonNullable<ReturnType<typeof useLeaderboard>["data"]>["entries"][number];

/** Rows shown before "Show all"; your own row is pinned above them when you're further down. */
const TOP = 5;

function BoardRow({ e }: { e: Entry }) {
  return (
    <li
      className={cn(
        "flex min-h-16 items-center gap-3 px-2.5 py-2",
        e.is_me && "bg-primary-soft ring-1 ring-primary-fill/50",
      )}
    >
      <span className="tnum w-7 shrink-0 text-center text-sm font-semibold text-ink-3">
        <span className="sr-only">Rank </span>
        {e.rank}
      </span>
      <span
        aria-hidden
        className={cn(
          "grid size-10 shrink-0 place-items-center text-sm font-semibold",
          e.is_me ? "bg-primary text-primary-ink" : "bg-surface-2 text-ink-2",
        )}
      >
        {initials(e.display_name)}
      </span>
      <span className={cn("min-w-0 flex-1 truncate text-[0.9375rem]", e.is_me ? "font-bold" : "font-medium")}>
        {e.display_name}
      </span>
      {e.is_me ? (
        <StatusTag tone="primary" icon={null} className="bg-surface">
          You
        </StatusTag>
      ) : null}
      <span className="tnum shrink-0 text-right text-sm text-ink-3">
        <span className="font-semibold text-ink">{num(e.weekly_xp)}</span> XP
      </span>
    </li>
  );
}

/** B15 Leaderboard. Opt-in only; only opted-in learners are listed. */
export function LeaderboardScreen() {
  const online = useOnline();
  const reasonId = useId();
  const qc = useQueryClient();
  const router = useRouter();
  const board = useLeaderboard();
  const profile = useProfile();
  const update = useUpdateProfile();

  const setOptIn = (value: boolean) => {
    if (!profile.data) return;
    update.mutate(toUpdate(profile.data, { leaderboard_opt_in: value }), {
      onSuccess: () => void qc.invalidateQueries({ queryKey: qk.leaderboard }),
    });
  };
  const me = board.data?.entries.find((e) => e.is_me);
  const optedIn = board.data?.opted_in ?? profile.data?.leaderboard_opt_in ?? false;
  const blocked = !online || !profile.data;

  return (
    <Content wide={false}>
      <PageHeader title={TERMS.leaderboard} message={MESSAGES.leaderboard} />
      {board.isPending ? (
        <Section busy aria-label="Loading leaderboard">
          <Skeleton className="mb-3 h-5 w-1/3" />
          <SkeletonRows rows={4} />
        </Section>
      ) : board.isError && !board.data ? (
        <Section aria-label={TERMS.leaderboard}>
          <ErrorState
            message="We couldn't load the leaderboard."
            error={board.error}
            onRetry={() => void board.refetch()}
            retrying={board.isRefetching}
          />
        </Section>
      ) : !optedIn ? (
        <Section aria-labelledby="optin-h" className="flex flex-col items-center px-5 py-6 text-center">
          <Tile icon={Trophy} size="lg" round className="mb-3 size-20 [&_svg]:size-8" />
          <SectionHeader id="optin-h" title="Off by Default" className="mb-1.5 justify-center" />
          <p className="max-w-[60ch] text-sm text-ink-2">
            Compare weekly XP with learners who chose to join. Your name appears only if you turn it on.
          </p>
          <Details label={LEARNER_DISCLOSURE.readMore} openLabel={LEARNER_DISCLOSURE.readLess} className="mb-2 items-center [&>button]:self-center">
            <p className="max-w-[60ch] text-sm text-ink-2">XP reflects effort, not readiness. You can leave at any time in Settings.</p>
          </Details>
          <FormError message={update.isError ? (isApiError(update.error) ? update.error.message : "We couldn't save that. Try again.") : null} />
          <div className="mt-3 flex w-full flex-col items-center gap-1.5">
            <Button
              variant="primary"
              size="lg"
              className="w-full"
              onClick={() => setOptIn(true)}
              loading={update.isPending}
              disabledReasonId={blocked ? reasonId : undefined}
            >
              Join Leaderboard
            </Button>
            {blocked ? (
              <DisabledReason id={reasonId} icon={!online ? "offline" : "alert"}>
                {!online ? REASONS.needsConnection : "Loading your settings"}
              </DisabledReason>
            ) : null}
          </div>
        </Section>
      ) : (
        <Section aria-labelledby="board-h">
          <div className="flex items-start gap-2">
            <SectionHeader id="board-h" title="This Week" meta="weekly XP" className="flex-1" />
            <MoreActions
              className="-mt-0.5 -mr-2"
              label="Leaderboard options"
              actions={[
                { label: TERMS.settings, icon: Settings, onSelect: () => router.push("/profile/settings") },
                {
                  label: "Leave Leaderboard",
                  icon: LogOut,
                  tone: "danger",
                  separated: true,
                  disabled: blocked || update.isPending,
                  onSelect: () => setOptIn(false),
                },
              ]}
            />
          </div>
          <FormError message={update.isError ? (isApiError(update.error) ? update.error.message : "We couldn't save that. Try again.") : null} />
          {board.data && board.data.entries.length ? (
            <>
              {me && me.rank > TOP ? (
                <ul aria-label="Your place this week" className="mb-2 border-b border-line pb-2">
                  <BoardRow e={me} />
                </ul>
              ) : null}
              <div role="group" aria-label="Weekly XP of learners who joined the leaderboard" className="flex flex-col">
                <ShowMore
                  items={board.data.entries}
                  initial={TOP}
                  className="flex flex-col gap-1"
                  render={(e) => <BoardRow key={`${e.rank}-${e.display_name}`} e={e} />}
                />
              </div>
            </>
          ) : (
            <EmptyState>No one has earned XP this week yet. Entries appear as learners study.</EmptyState>
          )}
          {!online ? (
            <DisabledReason id={reasonId} icon="offline" className="mt-2">
              {REASONS.needsConnection}
            </DisabledReason>
          ) : null}
        </Section>
      )}
    </Content>
  );
}
