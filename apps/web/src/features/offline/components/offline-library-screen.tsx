"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BookOpen, Check, CloudOff, RotateCw, Trash2 } from "lucide-react";
import { Tile, smallButton } from "@/shared/ui/kit";
import { cn } from "@/shared/lib/utils";
import { ACTIONS, LEARNER_DISCLOSURE, STATUS, TERMS } from "@/shared/content";
import { useConnectivity } from "@/shared/lib/connectivity";
import { bytes, num, shortDate } from "@/shared/lib/format";
import { getDB } from "@/shared/lib/offline/db";
import { startOfflineSession, syncOfflineSessions, xpTotal } from "@/shared/lib/offline/practice";
import { Button, buttonVariants } from "@/shared/ui/button";
import { Details, MoreActions, ShowMore } from "@/shared/ui/disclosure";
import { Section, SectionHeader } from "@/shared/ui/section";
import { SkeletonRows } from "@/shared/ui/skeleton";
import { StatusTag } from "@/shared/ui/status-tag";
import { EmptyState } from "@/shared/ui/states";
import { Content } from "@/shared/components/app-shell";
import { useOfflineLibrary } from "../hooks/use-offline-library";

function useStorageEstimate() {
  const [est, setEst] = React.useState<{ usage: number; quota: number } | null>(null);
  React.useEffect(() => {
    navigator.storage
      ?.estimate?.()
      .then((e) => setEst({ usage: e.usage ?? 0, quota: e.quota ?? 0 }))
      .catch(() => setEst(null));
  }, []);
  return est;
}

/** B22 Offline Library: downloaded sets, storage use, delete, offline sessions and their sync state. */
export function OfflineLibraryScreen() {
  const router = useRouter();
  const lib = useOfflineLibrary();
  const online = useConnectivity((s) => s.online);
  const est = useStorageEstimate();
  const [syncing, setSyncing] = React.useState(false);
  const waiting = lib?.sessions.filter((s) => s.status === "waiting" || s.status === "failed") ?? [];

  return (
    <Content wide={false}>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl leading-tight font-semibold">{TERMS.offlineLibrary}</h1>
        <p className="text-ink-2">Practice without a connection. Answers sync when you are back online.</p>
      </div>

      <Section aria-labelledby="sets-h" busy={!lib}>
        <SectionHeader
          id="sets-h"
          title="Downloaded Sets"
          meta={lib ? `${lib.sets.length} · ${bytes(lib.totalBytes)}` : undefined}
        />
        {!lib ? (
          <SkeletonRows rows={2} />
        ) : lib.sets.length === 0 ? (
          <EmptyState
            action={
              <Link href="/exams/practice" className={cn(buttonVariants({ variant: "ghost" }), "bg-primary-soft text-primary hover:bg-primary-soft/70")}>
                Browse Practice
              </Link>
            }
          >
            Download a practice set while online, then practice here without a connection.
          </EmptyState>
        ) : (
          <ul className="divide-y divide-line">
            {lib.sets.map((s) => (
              <li key={s.exam_id} className="flex min-h-16 items-center gap-3 py-3">
                <Tile icon={BookOpen} />
                <div className="min-w-0 flex-1">
                  <p className="text-[0.9375rem] leading-snug font-semibold">{s.exam.title}</p>
                  <p className="text-xs text-ink-3">
                    <span className="tnum">{s.items.length}</span> questions · {bytes(s.bytes)} · {shortDate(new Date(s.downloaded_at))}
                  </p>
                </div>
                <Button
                  variant="primary"
                  className={smallButton()}
                  onClick={async () => {
                    const session = await startOfflineSession(s.exam_id);
                    router.push(`/exams/offline/${s.exam_id}?session=${session.id}`);
                  }}
                >
                  Practice
                </Button>
                <MoreActions
                  className="-mr-2"
                  label={`More actions for ${s.exam.title}`}
                  actions={[
                    {
                      label: `${ACTIONS.delete} download`,
                      icon: Trash2,
                      tone: "danger",
                      onSelect: () => void getDB().practiceSets.delete(s.exam_id),
                    },
                  ]}
                />
              </li>
            ))}
          </ul>
        )}
        {est && est.quota ? (
          <Details label={LEARNER_DISCLOSURE.storage} openLabel={LEARNER_DISCLOSURE.hideStorage} className="mt-2">
            <p className="tnum bg-surface-2 px-3 py-2.5 text-xs text-ink-2">
              Storage used on this device: {bytes(est.usage)} of {bytes(est.quota)} available.
            </p>
          </Details>
        ) : null}
      </Section>

      <Section aria-labelledby="sync-h">
        <SectionHeader id="sync-h" title="Offline Sessions" meta={waiting.length ? `${waiting.length} waiting to sync` : undefined} />
        {!lib || lib.sessions.filter((s) => s.status !== "in_progress").length === 0 ? (
          <EmptyState>Sessions you finish offline appear here until they sync.</EmptyState>
        ) : (
          <div className="flex flex-col">
            <ShowMore
              items={lib.sessions.filter((s) => s.status !== "in_progress")}
              initial={3}
              className="divide-y divide-line"
              render={(s) => (
                <li key={s.id} className="flex min-h-16 items-center gap-3 py-3">
                  <Tile icon={s.status === "synced" ? Check : CloudOff} tone={s.status === "synced" ? "primary" : "neutral"} round />
                  <div className="min-w-0 flex-1">
                    <p className="text-[0.9375rem] leading-snug font-semibold">{s.exam_title}</p>
                    <p className="text-xs text-ink-3">
                      <span className="tnum font-semibold text-ink">{s.local_correct}</span> of <span className="tnum">{s.total}</span> correct on this device · {shortDate(s.started_at)}
                    </p>
                    {s.status === "synced" ? (
                      <p className="text-xs text-ink-3">
                        <span className="measure">{num(xpTotal(s.xp_awarded))}</span> XP confirmed
                      </p>
                    ) : (
                      <p className="text-xs text-ink-3">XP is confirmed after sync.</p>
                    )}
                    {s.last_error ? <p className="text-xs text-danger">{s.last_error}</p> : null}
                  </div>
                  {s.status === "synced" ? (
                    <StatusTag tone="success">{STATUS.synced}</StatusTag>
                  ) : (
                    <StatusTag tone="neutral" icon={CloudOff}>
                      {STATUS.waitingToSync}
                    </StatusTag>
                  )}
                </li>
              )}
            />
          </div>
        )}
        {waiting.length ? (
          <Button
            className="mt-3"
            loading={syncing}
            disabled={!online}
            onClick={async () => {
              setSyncing(true);
              try {
                await syncOfflineSessions();
              } finally {
                setSyncing(false);
              }
            }}
          >
            {!syncing ? <RotateCw aria-hidden /> : null}
            {online ? "Sync Now" : "Syncs when online"}
          </Button>
        ) : null}
      </Section>
    </Content>
  );
}
