"use client";

import Link from "next/link";
import { useId } from "react";
import { AlertCircle, Check, ChevronRight, Clock, GraduationCap, WifiOff } from "lucide-react";
import type { ExamMode, ExamModeSummary, FeedbackPolicy } from "@sulong/contracts";
import { useOverview } from "@/features/overview/api/overview";
import { boardButtonClass } from "@/features/overview/components/next-step-card";
import { useProfile } from "@/features/profile/api/profile";
import { useOfflineLibrary } from "@/features/offline/hooks/use-offline-library";
import {
  ACTIONS,
  ERRORS,
  FEEDBACK_LABEL,
  FEEDBACK_SHORT,
  LEVEL_LABEL,
  MESSAGES,
  MODE_DESCRIPTION,
  MODE_LABEL,
  MODE_NEXT_STEP,
  MODE_SLUG,
  REASONS,
  STATUS,
  TERMS,
} from "@/shared/content";
import { useOnline } from "@/shared/lib/connectivity";
import { bytes, countdown } from "@/shared/lib/format";
import { useCountdown } from "@/shared/lib/use-countdown";
import { cn } from "@/shared/lib/utils";
import { BannerMode, BannerOffline } from "@/shared/illustrations/banner-modes";
import { Button, buttonVariants } from "@/shared/ui/button";
import { Skeleton } from "@/shared/ui/skeleton";
import { StatusTag } from "@/shared/ui/status-tag";
import { ErrorState } from "@/shared/ui/states";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";
import { useExamModes } from "../api/exams";
import { MetaLine, SectionHead, ThumbRow, pillFaceClass } from "@/shared/ui/kit";

/** Feedback policy per mode is fixed by the contract's feedback_policy enum. */
const POLICY: Record<ExamMode, FeedbackPolicy> = {
  practice: "immediate",
  review: "immediate",
  challenge: "end",
  mock_board: "after_submit",
};
const NOT_SET = "Set per exam";
/** Lower-stakes options lead (B02 §1). */
const MODE_ORDER: ExamMode[] = ["practice", "challenge", "mock_board", "review"];

export function modeHref(mode: ExamMode) {
  return `/exams/${MODE_SLUG[mode]}`;
}

function blockedReason(m: ExamModeSummary, online: boolean): { text: string; offline: boolean } | null {
  if (!online && (m.mode === "challenge" || m.mode === "mock_board")) return { text: REASONS.needsConnection, offline: true };
  if (!m.available) return { text: m.unavailable_reason ?? "Not available right now", offline: false };
  return null;
}

/** One short line per card (timing and feedback). XP, hints and attempts live on the mode's own pages and the desktop comparison. */
function facts(m: ExamModeSummary) {
  return [
    { icon: Clock, text: m.timing_label ?? NOT_SET },
    { icon: Check, text: FEEDBACK_SHORT[POLICY[m.mode]] },
  ];
}

const choosePill = pillFaceClass("primary");

/** A large rounded mode card with its own illustration. The whole card is one link. */
function ModeCard({ m, online, offlineSets }: { m: ExamModeSummary; online: boolean; offlineSets: number }) {
  const why = blockedReason(m, online);
  const status =
    m.mode === "practice" && !online ? `${offlineSets} ${offlineSets === 1 ? "set" : "sets"} available offline` : m.status_line;
  const inner = (
    <>
      <BannerMode
        mode={m.mode}
        className={cn("size-[88px] shrink-0 md:size-[104px]", why && "opacity-60 grayscale")}
      />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="mb-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className={cn("text-[1.0625rem] leading-tight font-semibold", why ? "text-ink-3" : "group-hover:underline")}>
            {MODE_LABEL[m.mode]}
          </span>
          {m.recommended && !why ? (
            <StatusTag tone="primary" icon={null}>
              {STATUS.recommended}
            </StatusTag>
          ) : null}
        </span>
        <span className={cn("mb-1.5 block text-sm leading-snug", why ? "text-ink-3" : "text-ink-2")}>{MODE_DESCRIPTION[m.mode]}</span>
        <span className={cn("flex flex-wrap gap-x-3 gap-y-0.5 text-xs", why ? "text-ink-3" : "text-ink-2")}>
          {facts(m).map(({ icon: Icon, text }) => (
            <span key={text} className="inline-flex items-center gap-1">
              <Icon aria-hidden className="size-3.5" />
              <span className="tnum">{text}</span>
            </span>
          ))}
        </span>
        {why ? (
          <span className="mt-1.5 flex items-center gap-1.5 text-xs text-ink-2">
            {why.offline ? <WifiOff aria-hidden className="size-4" /> : <AlertCircle aria-hidden className="size-4" />}
            {why.text}
          </span>
        ) : (
          <span className="mt-2.5 flex items-center justify-between gap-2">
            <span className="tnum text-xs font-semibold text-primary">{status}</span>
            <span aria-hidden className={choosePill}>
              {ACTIONS.choose}
              <ChevronRight className="size-3.5" />
            </span>
          </span>
        )}
      </span>
    </>
  );
  const cls = "card flex h-full items-start gap-3.5 p-3.5";
  return (
    <li>
      {why ? (
        <div className={cn(cls, "cursor-not-allowed shadow-none")} aria-disabled="true">
          {inner}
        </div>
      ) : (
        <Link
          href={modeHref(m.mode)}
          className={cn(cls, "group motion-state no-underline hover:border-line-strong")}
          aria-label={`${MODE_LABEL[m.mode]}. ${MODE_DESCRIPTION[m.mode]} ${MODE_NEXT_STEP[m.mode]}.`}
        >
          {inner}
        </Link>
      )}
    </li>
  );
}

function ChooseCell({ m, online }: { m: ExamModeSummary; online: boolean }) {
  const reasonId = useId();
  const why = blockedReason(m, online);
  if (why) {
    return (
      <>
        <Button className="w-full" disabledReasonId={reasonId} aria-label={`Choose ${MODE_LABEL[m.mode]}, ${why.text}`}>
          {ACTIONS.choose}
        </Button>
        <p id={reasonId} className="mt-1.5 text-xs text-ink-2">
          {why.text}
        </p>
      </>
    );
  }
  return (
    <Link
      href={modeHref(m.mode)}
      className={cn(buttonVariants({ variant: m.recommended ? "primary" : "secondary" }), "w-full")}
      aria-label={`Choose ${MODE_LABEL[m.mode]}`}
    >
      {ACTIONS.choose}
    </Link>
  );
}

function ModeTable({ modes, online }: { modes: ExamModeSummary[]; online: boolean }) {
  const rows: [string, (m: ExamModeSummary) => string][] = [
    ["Timing", (m) => m.timing_label ?? NOT_SET],
    ["Feedback", (m) => FEEDBACK_LABEL[POLICY[m.mode]]],
    ["Hints", (m) => m.hints_label ?? NOT_SET],
    ["XP", (m) => m.xp_label ?? NOT_SET],
    ["Attempts", (m) => m.attempts_label ?? NOT_SET],
  ];
  return (
    <Table className="table-fixed">
      <TableCaption>Compare exam modes</TableCaption>
      <TableHeader className="bg-transparent">
        <TableRow className="border-t-0">
          <TableHead scope="col" className="w-[120px]">
            <span className="sr-only">Detail</span>
          </TableHead>
          {modes.map((m) => (
            <TableHead key={m.mode} scope="col" className="pt-4 text-base font-semibold text-ink">
              {MODE_LABEL[m.mode]}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map(([label, get]) => (
          <TableRow key={label}>
            <TableHead scope="row" className="font-medium text-ink-3">
              {label}
            </TableHead>
            {modes.map((m) => (
              <TableCell key={m.mode}>{get(m)}</TableCell>
            ))}
          </TableRow>
        ))}
        <TableRow>
          <TableHead scope="row">
            <span className="sr-only">Action</span>
          </TableHead>
          {modes.map((m) => (
            <TableCell key={m.mode} className="pb-4">
              <ChooseCell m={m} online={online} />
            </TableCell>
          ))}
        </TableRow>
      </TableBody>
    </Table>
  );
}

function ResumeStrip() {
  const { data } = useOverview();
  const step = data?.overview.next_step;
  const a = step?.kind === "resume" ? step.attempt : null;
  const remaining = useCountdown(a?.server_now, a?.deadline_at, data?.receivedAt);
  if (!a) return null;
  return (
    <Link
      href={`/attempts/${a.id}`}
      className="relative isolate flex items-center gap-3 overflow-hidden bg-board px-4 py-3.5 text-board-ink no-underline"
    >
      <span aria-hidden className="absolute -top-8 -left-8 -z-10 size-24 bg-board-deep opacity-70" />
      <span aria-hidden className="grid size-10 shrink-0 place-items-center bg-board-deep">
        <Clock className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[0.9375rem] font-semibold">{TERMS.examInProgress}</span>
        <span className="block truncate text-xs">
          {a.exam_title}
          {remaining != null ? (
            <>
              {" · "}
              <span className="measure">{countdown(remaining)}</span> left
            </>
          ) : null}
        </span>
      </span>
      <span className={cn(boardButtonClass, "pointer-events-none min-h-10 px-4 text-sm")}>{ACTIONS.resumeExam}</span>
    </Link>
  );
}

/** B02 Exam Selection. Large illustrated mode cards (two columns from md); from 1200 px a comparison table follows. */
export function ExamSelectionScreen() {
  const online = useOnline();
  const { data: modes, isPending, isError, error, refetch, isRefetching } = useExamModes();
  const { data: profile, isPending: profilePending } = useProfile();
  const library = useOfflineLibrary();
  const ordered = modes ? [...modes].sort((a, b) => MODE_ORDER.indexOf(a.mode) - MODE_ORDER.indexOf(b.mode)) : [];
  const setCount = library?.sets.length ?? 0;
  const track = profile?.level
    ? `${LEVEL_LABEL[profile.level]}${profile.specialization ? ` · ${profile.specialization.name}` : ""}`
    : null;

  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-5 px-4 pt-4 pb-6 md:max-w-[720px] md:px-6 md:pt-6 md:pb-8 xl:max-w-[1160px] xl:px-8 xl:pt-8 xl:pb-10">
      <div className="flex flex-col gap-0.5">
        {profilePending ? (
          <Skeleton className="mb-2.5 h-7 w-44" />
        ) : track ? (
          <p className="-mt-2 flex flex-wrap items-center gap-x-1">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-3 py-1 text-xs font-medium text-primary">
              <GraduationCap aria-hidden className="size-4" />
              <span className="sr-only">Your track: </span>
              {track}
            </span>
            <Link
              href="/profile/settings#track"
              className="inline-flex min-h-11 items-center px-2 text-xs font-semibold text-primary underline underline-offset-[3px]"
              aria-label="Change your track"
            >
              {ACTIONS.change}
            </Link>
          </p>
        ) : null}
        <h1 className="text-xl leading-tight font-semibold tracking-[-0.01em] xl:text-2xl">{TERMS.examSelection}</h1>
        <p className="text-sm text-ink-2">{MESSAGES.examSelection}</p>
      </div>

      <ResumeStrip />

      <section aria-labelledby="modes-h" aria-busy={isPending || undefined}>
        <SectionHead id="modes-h" title="Exam modes" />
        {isPending ? (
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {[0, 1, 2, 3].map((i) => (
              <li key={i} aria-hidden className="card flex gap-3.5 p-3.5">
                <Skeleton className="size-[88px]" />
                <span className="flex flex-1 flex-col gap-2 pt-1">
                  <Skeleton className="h-4 w-2/5" />
                  <Skeleton className="h-3 w-4/5" />
                  <Skeleton className="h-3 w-3/5" />
                </span>
              </li>
            ))}
          </ul>
        ) : isError && !modes ? (
          <div className="card p-4">
            <ErrorState message={ERRORS.exams} error={error} onRetry={() => void refetch()} retrying={isRefetching} />
          </div>
        ) : (
          <>
            <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:gap-4">
              {ordered.map((m) => (
                <ModeCard key={m.mode} m={m} online={online} offlineSets={setCount} />
              ))}
            </ul>
            <div className="card mt-5 hidden px-2 xl:block">
              <h3 className="px-3.5 pt-4 text-base font-semibold">Compare modes</h3>
              <ModeTable modes={ordered} online={online} />
            </div>
          </>
        )}
      </section>

      {!isError || modes ? (
        <section aria-labelledby="offline-h">
          <SectionHead id="offline-h" title={TERMS.offlineLibrary} />
          <Link href="/exams/offline" className="group block no-underline xl:max-w-[560px]">
            <ThumbRow
              className="motion-state group-hover:border-line-strong"
              thumb={<BannerOffline className="size-14 shrink-0" />}
              title={<span className="group-hover:underline">Open {TERMS.offlineLibrary}</span>}
              aside={<ChevronRight aria-hidden className="size-5 text-ink-3" />}
            >
              <MetaLine className="tnum">
                {!online
                  ? `Practice without a connection. ${setCount} ${setCount === 1 ? "set" : "sets"} ready.`
                  : setCount
                    ? `${setCount} practice ${setCount === 1 ? "set" : "sets"} downloaded · ${bytes(library?.totalBytes ?? 0)}`
                    : "Download practice sets to study without a connection."}
              </MetaLine>
            </ThumbRow>
          </Link>
        </section>
      ) : null}

      <p className="text-center text-xs text-balance text-ink-3 xl:text-left">
        Mock Board Exams follow the PRC weighting for your track. Scores are practice results, not LET results.
      </p>
    </div>
  );
}
