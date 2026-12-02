"use client";

import * as React from "react";
import Link from "next/link";
import { Download, ListChecks, Timer } from "lucide-react";
import { Mark } from "@/shared/ui/mark";
import type { ExamCard } from "@sulong/contracts";
import { useOfflineLibrary } from "@/features/offline/hooks/use-offline-library";
import { ACTIONS, ERRORS, REASONS, TERMS } from "@/shared/content";
import { isApiError } from "@/shared/lib/api";
import { useOnline } from "@/shared/lib/connectivity";
import { downloadPracticeSet } from "@/shared/lib/offline/practice";
import { BannerMode } from "@/shared/illustrations/banner-modes";
import { SubjectThumb } from "@/shared/illustrations/subject-thumb";
import { Button } from "@/shared/ui/button";
import { DisabledReason, EmptyState, ErrorState } from "@/shared/ui/states";
import { Content } from "@/shared/components/app-shell";
import { useExams } from "../api/exams";
import { MetaLine, PillButton, PillLink, RowSkeletons, SectionHead, ThumbRow } from "@/shared/ui/kit";

function DownloadButton({ exam, downloaded, online }: { exam: ExamCard; downloaded: boolean; online: boolean }) {
  const reasonId = React.useId();
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);
  if (downloaded) {
    return (
      <span className="inline-flex min-h-11 items-center gap-1.5 text-xs font-semibold text-success">
        <Mark kind="tick" size={16} /> Downloaded
      </span>
    );
  }
  if (!exam.downloadable) return null;
  return (
    <div className="flex flex-col items-start gap-0.5">
      <Button
        variant="ghost"
        className="-ml-2 min-h-11 px-2 text-xs font-semibold text-primary [&_svg]:size-4"
        aria-label={`${ACTIONS.download} ${exam.title} for offline use`}
        loading={busy}
        disabledReasonId={online ? undefined : reasonId}
        onClick={async () => {
          setBusy(true);
          setErr(null);
          try {
            await downloadPracticeSet(exam.id);
          } catch (e) {
            setErr(isApiError(e) && e.isNetwork ? REASONS.needsConnection : "Download failed. Try again.");
          } finally {
            setBusy(false);
          }
        }}
      >
        {!busy ? <Download aria-hidden /> : null}
        {ACTIONS.download}
      </Button>
      {!online ? (
        <DisabledReason id={reasonId} icon="offline">
          {REASONS.needsConnection}
        </DisabledReason>
      ) : null}
      {err ? (
        <p role="alert" className="text-xs text-danger">
          {err}
        </p>
      ) : null}
    </div>
  );
}

function StartAction({ exam, online }: { exam: ExamCard; online: boolean }) {
  const reasonId = React.useId();
  if (exam.available && online) {
    return (
      <PillLink href={`/exams/practice/${exam.id}`} aria-label={`Start ${exam.title}`}>
        Start
      </PillLink>
    );
  }
  return (
    <>
      <PillButton disabledReasonId={reasonId} aria-label={`Start ${exam.title}`}>
        Start
      </PillButton>
      <span id={reasonId} className="sr-only">
        {!online ? REASONS.needsConnection : (exam.unavailable_reason ?? "Not available right now")}
      </span>
    </>
  );
}

/** B10 Practice: practice sets for the learner's track as thumbnail rows, each downloadable for offline use. */
export function PracticeScreen() {
  const online = useOnline();
  const { data, isPending, isError, error, refetch, isRefetching } = useExams("practice");
  const library = useOfflineLibrary();
  const downloaded = new Set(library?.sets.map((s) => s.exam_id));
  return (
    <Content wide={false}>
      <div className="flex items-center gap-4">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl leading-tight font-semibold xl:text-2xl">{TERMS.practice}</h1>
          <p className="text-sm text-ink-2">Learn at your own pace. See the answer after each question.</p>
        </div>
        <BannerMode mode="practice" className="size-16 shrink-0" />
      </div>
      <section aria-labelledby="sets-h" aria-busy={isPending || undefined}>
        <SectionHead id="sets-h" title="Practice sets" meta={data?.length ? `${data.length} for your track` : undefined} />
        {isPending ? (
          <RowSkeletons />
        ) : isError && !data ? (
          <div className="card p-4">
            {online ? (
              <ErrorState message={ERRORS.exams} error={error} onRetry={() => void refetch()} retrying={isRefetching} />
            ) : (
              <EmptyState
                action={
                  <Link href="/exams/offline" className="link inline-flex min-h-11 items-center">
                    {ACTIONS.practiceOffline}
                  </Link>
                }
              >
                You&apos;re offline. Your downloaded sets are in the {TERMS.offlineLibrary}.
              </EmptyState>
            )}
          </div>
        ) : data.length === 0 ? (
          <EmptyState className="card px-4 py-3">
            No practice sets for your track yet. New sets appear here when they are published.
          </EmptyState>
        ) : (
          <ul className="flex flex-col gap-2.5">
            {data.map((e) => (
              <li key={e.id}>
                <ThumbRow
                  thumb={<SubjectThumb name={e.subject?.name ?? e.title} />}
                  title={
                    e.available && online ? (
                      <Link href={`/exams/practice/${e.id}`} className="no-underline hover:underline">
                        {e.title}
                      </Link>
                    ) : (
                      e.title
                    )
                  }
                  aside={<StartAction exam={e} online={online} />}
                >
                  {e.subject?.name ? <MetaLine>{e.subject.name}</MetaLine> : null}
                  <MetaLine>
                    <span className="inline-flex items-center gap-1">
                      <ListChecks aria-hidden />
                      <span className="measure text-ink">{e.item_count}</span> questions
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Timer aria-hidden />
                      Untimed
                    </span>
                    <span>{e.xp_hint}</span>
                  </MetaLine>
                  {!e.available ? <MetaLine>{e.unavailable_reason}</MetaLine> : null}
                  <DownloadButton exam={e} downloaded={downloaded.has(e.id)} online={online} />
                </ThumbRow>
              </li>
            ))}
          </ul>
        )}
      </section>
      <Link href="/exams/offline" className="link inline-flex min-h-11 items-center self-start">
        Open {TERMS.offlineLibrary}
      </Link>
    </Content>
  );
}
