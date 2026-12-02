"use client";

import { useEffect, useRef, useState } from "react";
import { countdown } from "@/shared/lib/format";
import { crossedThreshold } from "@/shared/lib/server-time";
import { cn } from "@/shared/lib/utils";

const LOW_MS = 5 * 60_000;

/**
 * The cover-strip countdown, set in the measurement face. Under five minutes the box takes the caution
 * flag AND changes its label to "Hurry", so the state is never colour alone.
 * Screen readers hear it only at the configured thresholds (30, 10, 5 and 1 minute), never on every tick.
 */
export function ExamTimer({ remainingMs }: { remainingMs: number | null }) {
  const prev = useRef<number | null>(null);
  const [announcement, setAnnouncement] = useState("");
  useEffect(() => {
    const t = crossedThreshold(prev.current, remainingMs);
    prev.current = remainingMs;
    if (t != null) {
      const mins = Math.round(t / 60_000);
      setAnnouncement(`${mins} ${mins === 1 ? "minute" : "minutes"} left`);
    }
  }, [remainingMs]);
  const box = "flex h-10 shrink-0 items-center gap-2 rounded-xl border px-3";
  if (remainingMs == null) {
    return <span className={cn(box, "label border-white/40 text-board-ink")}>Untimed</span>;
  }
  const low = remainingMs <= LOW_MS;
  return (
    <>
      <span aria-hidden className={cn(box, low ? "border-warning-fill bg-warning-soft text-warning" : "border-white/40 text-board-ink")}>
        <span className="font-label text-2xs font-bold">{low ? "Hurry" : "Time left"}</span>
        <b className="measure text-[1.0625rem] leading-none">{countdown(remainingMs)}</b>
      </span>
      <span className="sr-only">Time left {countdown(remainingMs)}</span>
      <span className="sr-only" role="status" aria-live="polite">
        {announcement}
      </span>
    </>
  );
}
