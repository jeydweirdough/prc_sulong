"use client";

import * as React from "react";
import Link from "next/link";
import { RotateCw, TimerReset } from "lucide-react";
import type { AdminAttempt } from "@sulong/contracts";
import { useCursorList } from "@/features/admin/api/admin";
import { AdminPage, LoadMore, MutationFeedback, TableFrame, thead, PhoneMeta, wideCell } from "@/features/admin/components/common";
import { ExtendTimeDialog } from "./extend-time-dialog";
import { qk } from "@/shared/lib/query";
import { countdown } from "@/shared/lib/format";
import { Button } from "@/shared/ui/button";
import { Details } from "@/shared/ui/disclosure";
import { SkeletonRows } from "@/shared/ui/skeleton";
import { EmptyState, ErrorState } from "@/shared/ui/states";
import { StatusTag } from "@/shared/ui/status-tag";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";
import { ADMIN_FEEDBACK, ADMIN_TERMS, MODE_LABEL, TERMS } from "@/shared/content";

const POLL_MS = 15_000;

function useNow(ms = 1000) {
  const [now, setNow] = React.useState(() => Date.now());
  React.useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

/** Remaining = (deadline_at − server_now) − local time elapsed since the response arrived. Never the device clock alone. */
export function remainingMs(a: Pick<AdminAttempt, "deadline_at" | "server_now">, fetchedAt: number, now: number): number | null {
  if (!a.deadline_at) return null;
  return new Date(a.deadline_at).getTime() - new Date(a.server_now).getTime() - (now - fetchedAt);
}

const timeFmt = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Manila", hour: "numeric", minute: "2-digit", second: "2-digit" });

const clockFmt = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Manila", hour: "numeric", minute: "2-digit" });

/** C12 Exam Monitoring: live attempts, polled every 15 s, with Extend Time for timed attempts. */
export function MonitoringScreen() {
  const filters = { status: "in_progress" };
  const list = useCursorList<AdminAttempt>(qk.admin.attempts(filters), "/admin/attempts", filters, { limit: 50, refetchInterval: POLL_MS });
  const now = useNow();
  const fetchedAt = list.dataUpdatedAt || now;
  const count = list.items.length;
  const [target, setTarget] = React.useState<AdminAttempt | null>(null);
  const [extended, setExtended] = React.useState<string | null>(null);

  // Announce only when the number of live attempts changes, not on every poll.
  const [announce, setAnnounce] = React.useState("");
  const prev = React.useRef<number | null>(null);
  React.useEffect(() => {
    if (list.isPending) return;
    if (prev.current !== null && prev.current !== count) {
      setAnnounce(`${count} live ${count === 1 ? "attempt" : "attempts"}.`);
    }
    prev.current = count;
  }, [count, list.isPending]);

  return (
    <AdminPage
      title={ADMIN_TERMS.examMonitoring}
      description="Attempts in progress right now. The list refreshes every 15 seconds; time remaining follows the server clock. Extend Time adds minutes to a timed attempt."
      actions={
        <Button variant="secondary" loading={list.isFetching && !list.isPending} onClick={() => list.refetch()}>
          {!(list.isFetching && !list.isPending) ? <RotateCw aria-hidden /> : null} Refresh
        </Button>
      }
    >
      <div className="flex flex-wrap items-center gap-3 text-sm text-ink-2">
        <span className="tnum font-semibold text-ink">
          {list.isPending ? "Loading…" : `${count}${list.hasNextPage ? "+" : ""} live ${count === 1 ? "attempt" : "attempts"}`}
        </span>
        {list.dataUpdatedAt ? <span className="tnum">Updated {timeFmt.format(list.dataUpdatedAt)}</span> : null}
        {list.isError && list.items.length ? <span className="font-semibold text-danger">Refresh failed. Showing the last update.</span> : null}
        <span className="sr-only" role="status" aria-live="polite">
          {announce}
        </span>
      </div>

      <MutationFeedback status={extended ? "success" : "idle"} success={extended} />

      <TableFrame>
        {list.isPending ? (
          <div className="p-4">
            <SkeletonRows rows={4} />
          </div>
        ) : list.isError && !list.items.length ? (
          <div className="p-4">
            <ErrorState message={ADMIN_FEEDBACK.loadFailed("live attempts")} error={list.error} onRetry={() => list.refetch()} retrying={list.isRefetching} />
          </div>
        ) : count === 0 ? (
          <div className="p-4">
            <EmptyState>No attempts are in progress. This list updates on its own.</EmptyState>
          </div>
        ) : (
          <Table>
            <TableCaption>Live attempts</TableCaption>
            <TableHeader className={thead}>
              <TableRow>
                <TableHead scope="col">Learner</TableHead>
                <TableHead scope="col" className={wideCell}>Exam</TableHead>
                <TableHead scope="col" className="hidden lg:table-cell">Mode</TableHead>
                <TableHead scope="col" className={`text-right ${wideCell}`}>Answered</TableHead>
                <TableHead scope="col" className="hidden lg:table-cell">Started</TableHead>
                <TableHead scope="col" className="text-right">Time remaining</TableHead>
                <TableHead scope="col"><span className="sr-only">Detail</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.items.map((a) => {
                const ms = remainingMs(a, fetchedAt, now);
                const low = ms != null && ms < 5 * 60_000;
                return (
                  <TableRow key={a.id}>
                    <TableHead scope="row" className="font-normal text-ink">
                      <span className="block font-semibold">{a.user.display_name}</span>
                      <span className="hidden text-xs text-ink-3 md:block">{a.user.email}</span>
                      <PhoneMeta>
                        {a.exam_title} · {a.answered} of {a.total}
                      </PhoneMeta>
                    </TableHead>
                    <TableCell className={`min-w-48 ${wideCell}`}>{a.exam_title}</TableCell>
                    <TableCell className="hidden whitespace-nowrap lg:table-cell">{MODE_LABEL[a.mode] ?? a.mode}</TableCell>
                    <TableCell className={`text-right whitespace-nowrap ${wideCell}`}>
                      {a.answered} of {a.total}
                    </TableCell>
                    <TableCell className="hidden whitespace-nowrap lg:table-cell">{timeFmt.format(new Date(a.started_at))}</TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      {ms == null ? (
                        <span className="text-ink-3">Untimed</span>
                      ) : ms <= 0 ? (
                        <StatusTag tone="danger">{TERMS.timesUp}</StatusTag>
                      ) : (
                        <span className={low ? "font-bold text-warning" : "font-semibold"}>
                          {countdown(ms)}
                          {low ? <span className="sr-only"> (under 5 minutes)</span> : null}
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="py-1.5 whitespace-nowrap">
                      <span className="flex items-center gap-2">
                        {ms != null && ms > 0 ? (
                          <Button variant="secondary" onClick={() => (setExtended(null), setTarget(a))} aria-label={`Extend Time for ${a.user.display_name}`}>
                            <TimerReset aria-hidden /> <span className="hidden md:inline">Extend Time</span>
                          </Button>
                        ) : null}
                        <Link href={`/admin/attempts/${a.id}`} className="link text-sm" aria-label={`Open attempt by ${a.user.display_name}`}>
                          Open
                        </Link>
                      </span>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </TableFrame>
      {count ? (
        <LoadMore hasMore={Boolean(list.hasNextPage)} loading={list.isFetchingNextPage} onLoad={() => list.fetchNextPage()} shown={count} noun="attempts" />
      ) : null}
      <Details label="About Extend Time" openLabel="Hide">
        <p className="text-xs text-ink-3">
          Extend Time is available for live timed attempts and is audit-logged with its reason. Integrity flags are not available yet.
        </p>
      </Details>
      {target ? (
        <ExtendTimeDialog
          key={target.id}
          attempt={target}
          open
          onOpenChange={(o) => {
            if (!o) setTarget(null);
          }}
          onDone={(res, a, minutes) =>
            setExtended(
              `Added ${minutes} minutes for ${a.user.display_name}. New deadline ${clockFmt.format(new Date(res.deadline_at))} (was ${clockFmt.format(new Date(res.previous_deadline_at))}).`,
            )
          }
        />
      ) : null}
    </AdminPage>
  );
}
