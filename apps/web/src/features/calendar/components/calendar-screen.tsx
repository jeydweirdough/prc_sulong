"use client";

import * as React from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { AttemptSummary } from "@sulong/contracts";
import { useProfile } from "@/features/profile/api/profile";
import { useHistory } from "@/features/progress/api/progress";
import { ERRORS, MODE_LABEL } from "@/shared/content";
import { dateKeyParts, pct, phDateKey, phMinutes, shiftDateKey } from "@/shared/lib/format";
import { cn } from "@/shared/lib/utils";
import { Skeleton } from "@/shared/ui/skeleton";
import { ErrorState } from "@/shared/ui/states";

const HOUR_PX = 64;
const PX_PER_MIN = HOUR_PX / 60;

function hhmm(mins: number) {
  const h = Math.floor(mins / 60) % 24;
  return `${String(h).padStart(2, "0")}:00`;
}

function daysBetween(a: string, b: string) {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

/* ------------------------------------------------------------------ header card */

function MonthCard({
  selected,
  today,
  studied,
  onSelect,
  examDate,
}: {
  selected: string;
  today: string;
  studied: Set<string>;
  onSelect: (key: string) => void;
  examDate: string | null | undefined;
}) {
  const p = dateKeyParts(selected);
  const showYear = p.year !== dateKeyParts(today).year;
  const days = [-2, -1, 0, 1, 2].map((n) => shiftDateKey(selected, n));
  const left = examDate ? daysBetween(today, examDate) : null;

  return (
    <section aria-label="Choose a day" className="relative overflow-hidden rounded-[28px] bg-teal px-4 pt-4 pb-5 text-white">
      {/* soft rings, as in the reference */}
      <span aria-hidden className="pointer-events-none absolute -right-10 -bottom-12 size-40 rounded-full border-[14px] border-white/5" />
      <span aria-hidden className="pointer-events-none absolute right-6 bottom-6 size-12 rounded-full border-[6px] border-white/5" />

      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => onSelect(shiftDateKey(selected, 0, -1))}
          className="grid size-11 place-items-center rounded-full hover:bg-surface/10"
          aria-label="Previous month"
        >
          <ChevronLeft aria-hidden className="size-6" />
        </button>
        <h1 className="text-lg font-semibold" aria-live="polite">
          {p.month}
          {showYear ? ` ${p.year}` : ""}
        </h1>
        <button
          type="button"
          onClick={() => onSelect(shiftDateKey(selected, 0, 1))}
          className="grid size-11 place-items-center rounded-full hover:bg-surface/10"
          aria-label="Next month"
        >
          <ChevronRight aria-hidden className="size-6" />
        </button>
      </div>

      <ul className="mt-4 grid grid-cols-5 gap-1">
        {days.map((key) => {
          const d = dateKeyParts(key);
          const active = key === selected;
          return (
            <li key={key}>
              <button
                type="button"
                onClick={() => onSelect(key)}
                aria-pressed={active}
                aria-label={`${d.weekdayLong}, ${d.month} ${d.day}${studied.has(key) ? ", studied" : ""}${key === today ? ", today" : ""}`}
                className="flex w-full flex-col items-center gap-2"
              >
                <span className="text-xs text-white/75">{d.weekdayShort}</span>
                <span
                  className={cn(
                    "motion-state grid size-11 place-items-center rounded-full text-base",
                    active ? "bg-sun font-bold text-white" : "font-medium text-white hover:bg-surface/10",
                  )}
                >
                  {d.day}
                </span>
                <span
                  aria-hidden
                  className={cn("size-1 rounded-full", studied.has(key) ? (active ? "bg-surface" : "bg-sun") : "bg-transparent")}
                />
              </button>
            </li>
          );
        })}
      </ul>

      <Link
        href="/profile/settings#track"
        className="motion-state relative mt-4 flex min-h-14 items-center justify-center rounded-2xl bg-sun px-4 text-base font-semibold text-white no-underline hover:bg-sun-deep"
      >
        {left == null
          ? "Set Exam Date"
          : left > 0
            ? `${left} ${left === 1 ? "day" : "days"} to Board Exam`
            : left === 0
              ? "Board Exam is today"
              : "Set Next Exam Date"}
      </Link>
    </section>
  );
}

/* ------------------------------------------------------------------ timeline */

interface Slot {
  attempt: AttemptSummary;
  start: number;
  end: number;
}

function slotsFor(attempts: AttemptSummary[]): Slot[] {
  return attempts
    .map((a) => {
      const start = phMinutes(a.started_at);
      const endAt = a.submitted_at ?? (a.status === "in_progress" ? a.server_now : null);
      const end = endAt ? Math.max(start + 30, phMinutes(endAt)) : start + 45;
      return { attempt: a, start, end: Math.min(end, 24 * 60) };
    })
    .sort((x, y) => x.start - y.start);
}

function SessionCard({ slot, top, height, tone }: { slot: Slot; top: number; height: number; tone: "peach" | "white" }) {
  const a = slot.attempt;
  const live = a.status === "in_progress";
  const score = a.score_pct != null && a.mode !== "practice" ? pct(a.score_pct) : null;
  const href = live ? `/attempts/${a.id}` : `/attempts/${a.id}/results`;
  return (
    <Link
      href={href}
      style={{ top, minHeight: height }}
      className={cn(
        "motion-state absolute right-0 left-14 flex flex-col justify-center rounded-2xl px-4 py-3 no-underline shadow-card active:scale-[0.99]",
        tone === "peach" ? "bg-peach" : "bg-surface",
      )}
    >
      <span className="line-clamp-2 text-sm leading-snug font-semibold text-ink">{a.subject ?? a.exam_title}</span>
      <span className="mt-1 text-2xs text-ink-3">
        {MODE_LABEL[a.mode]}
        {live ? " · In progress" : score ? ` · ${score}` : ` · ${a.answered} of ${a.total} answered`}
      </span>
    </Link>
  );
}

function Timeline({ slots, nowMin }: { slots: Slot[]; nowMin: number | null }) {
  const first = slots[0]?.start ?? 9 * 60;
  const last = slots.length ? Math.max(...slots.map((s) => s.end)) : 13 * 60;
  let startH = Math.min(9, Math.floor(first / 60));
  let endH = Math.max(startH + 4, Math.ceil(last / 60));
  if (nowMin != null) {
    startH = Math.min(startH, Math.floor(nowMin / 60));
    endH = Math.max(endH, Math.ceil(nowMin / 60) + 1);
  }
  endH = Math.min(24, endH);
  const hours = Array.from({ length: endH - startH + 1 }, (_, i) => startH + i);
  const y = (min: number) => (min - startH * 60) * PX_PER_MIN;

  // Keep cards from overlapping: push each one below the previous.
  const placed = slots.reduce<{ s: Slot; top: number; height: number }[]>((acc, s) => {
    const prev = acc[acc.length - 1];
    const floor = prev ? prev.top + prev.height + 8 : -Infinity;
    const top = Math.max(y(s.start), floor);
    const height = Math.max(64, (s.end - s.start) * PX_PER_MIN - 8);
    return [...acc, { s, top, height }];
  }, []);
  const lastCard = placed[placed.length - 1];
  const total = Math.max(y(endH * 60), lastCard ? lastCard.top + lastCard.height : 0);

  return (
    <div className="relative" style={{ height: total }}>
      {hours.map((h) => (
        <span key={h} className="absolute left-0 font-medium -translate-y-1/2 text-xs text-ink-3" style={{ top: y(h * 60) }}>
          {hhmm(h * 60)}
        </span>
      ))}
      {placed.map(({ s, top, height }, i) => (
        <SessionCard key={s.attempt.id} slot={s} top={top} height={height} tone={i % 2 === 0 ? "peach" : "white"} />
      ))}
      {nowMin != null ? (
        <div aria-hidden className="pointer-events-none absolute right-0 left-0 z-10 flex items-center" style={{ top: y(nowMin) }}>
          <span className="size-2.5 -translate-x-1/2 rounded-full border-2 border-sun bg-bg" />
          <span className="h-0.5 flex-1 bg-sun" />
        </div>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ screen */

/** Calendar: month and day strip, exam-date countdown, and the day's study sessions on a timeline. */
export function CalendarScreen() {
  const today = phDateKey();
  const [selected, setSelected] = React.useState(today);
  const { data: profile } = useProfile();
  const history = useHistory(50);

  const attempts = React.useMemo(() => history.data?.pages.flatMap((p) => p.items) ?? [], [history.data]);
  const studied = React.useMemo(() => new Set(attempts.map((a) => phDateKey(a.started_at))), [attempts]);
  const dayAttempts = attempts.filter((a) => phDateKey(a.started_at) === selected);
  const slots = slotsFor(dayAttempts);
  const p = dateKeyParts(selected);
  const isToday = selected === today;

  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-6 px-5 pt-6 pb-8 md:max-w-[720px] md:px-6">
      <MonthCard selected={selected} today={today} studied={studied} onSelect={setSelected} examDate={profile?.target_exam_date} />

      <section aria-labelledby="day-h" aria-busy={history.isPending || undefined} className="flex flex-col gap-5">
        <h2 id="day-h" className="text-lg font-bold text-ink">
          {p.weekdayLong}, {p.ordinal}
        </h2>

        {history.isPending ? (
          <div className="flex flex-col gap-3 pl-14">
            <Skeleton className="h-20 rounded-2xl" />
            <Skeleton className="h-20 rounded-2xl" />
          </div>
        ) : history.isError && !history.data ? (
          <ErrorState message={ERRORS.overviewSection("study sessions")} error={history.error} onRetry={() => void history.refetch()} retrying={history.isRefetching} />
        ) : (
          <>
            <Timeline slots={slots} nowMin={isToday ? phMinutes() : null} />
            {!slots.length ? (
              <div className="rounded-2xl bg-surface px-4 py-4 text-center text-sm text-ink-2 shadow-card">
                {selected > today ? "Nothing on this day yet." : "No study sessions on this day."}
                {selected >= today ? (
                  <Link href="/exams" className="mt-1 block font-semibold text-sun-deep no-underline hover:underline">
                    Start an exam
                  </Link>
                ) : null}
              </div>
            ) : null}
          </>
        )}
      </section>
    </div>
  );
}
