"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, BarChart3, ChevronRight, TrendingUp } from "lucide-react";
import type { Readiness } from "@sulong/contracts";
import { READINESS_DISCLAIMER, STATUS, SUBJECT_KIND_LABEL, TERMS } from "@/shared/content";
import { num, pct, signedPct } from "@/shared/lib/format";
import { cn } from "@/shared/lib/utils";
import { textLinkClass } from "@/shared/ui/button";
import { EmptyState } from "@/shared/ui/states";
import { SoftBar, StatChip } from "@/shared/ui/kit";

/** 0–100 rounded track with the estimated band in green and the passing mark drawn as a rounded rule. */
export function ReadinessTrack({ low, high, passing }: { low: number | null; high: number | null; passing: number }) {
  const hasBand = low != null && high != null;
  const label = hasBand
    ? `Estimated range ${Math.round(low)} to ${Math.round(high)} percent. ${TERMS.passingMark} ${passing} percent.`
    : `No estimate yet. ${TERMS.passingMark} ${passing} percent.`;
  return (
    <div role="img" aria-label={label} className="relative pt-7 pb-1">
      <div className="relative h-3 bg-surface-2">
        {hasBand ? (
          <span
            className="absolute inset-y-0 bg-primary-fill"
            style={{ left: `${low}%`, width: `${Math.max(2, high - low)}%` }}
          />
        ) : null}
        <span className="absolute -top-7 -bottom-1.5 w-[3px] -translate-x-1/2 bg-ink" style={{ left: `${passing}%` }}>
          <span className={cn("absolute -top-0.5 flex items-baseline gap-1.5 whitespace-nowrap", passing > 55 ? "right-2.5" : "left-2.5")}>
            <span className="text-xs text-ink-3">{TERMS.passingMark}</span>
            <span className="tnum text-sm font-semibold text-ink">{passing}%</span>
          </span>
        </span>
      </div>
      <div aria-hidden className="tnum mt-1.5 flex justify-between text-2xs text-ink-3">
        <span>0</span>
        <span>100</span>
      </div>
    </div>
  );
}

/**
 * Exam Readiness: an estimated range, never a single predicted score. Locked
 * until real Mock Board evidence exists. `showParts` adds the PRC part weights and
 * the 50% floor (B17).
 */
export function ReadinessEstimate({
  readiness,
  showParts = false,
  lockedLink,
  footnote,
}: {
  readiness: Readiness;
  showParts?: boolean;
  lockedLink?: { href: string; label: string };
  footnote?: React.ReactNode;
}) {
  if (readiness.locked || readiness.estimate_low == null || readiness.estimate_high == null) {
    return (
      <>
        <ReadinessTrack low={null} high={null} passing={readiness.passing_mark} />
        <EmptyState
          action={
            lockedLink ? (
              <Link href={lockedLink.href} className={textLinkClass}>
                {lockedLink.label}
              </Link>
            ) : undefined
          }
        >
          {readiness.unlock_hint ?? "Take 1 Mock Board Exam to see your estimate. It uses your real results only."}
        </EmptyState>
      </>
    );
  }
  return (
    <>
      <div className="mb-1 flex flex-wrap items-baseline gap-2">
        <b className="tnum text-2xl leading-none font-bold">
          {Math.round(readiness.estimate_low)}–{pct(readiness.estimate_high)}
        </b>
        <span className="text-xs text-ink-3">{TERMS.estimatedRange}</span>
      </div>
      <ReadinessTrack low={readiness.estimate_low} high={readiness.estimate_high} passing={readiness.passing_mark} />
      <div className="mt-3 grid grid-cols-2 gap-2.5">
        <StatChip icon={BarChart3} label="Average score" value={pct(readiness.average_score)} note="last 5 exams" />
        <StatChip
          icon={TrendingUp}
          label="Change"
          value={readiness.change_pct == null ? "–" : signedPct(readiness.change_pct)}
          note="from last week"
        />
      </div>
      {showParts && readiness.parts.length ? (
        <div className="mt-4">
          <h3 className="mb-1 text-sm font-semibold text-ink">Parts</h3>
          <ul className="flex flex-col divide-y divide-line">
            {readiness.parts.map((p) => (
              <li key={p.subject_kind} className="py-3">
                <div className="mb-2 flex flex-wrap items-baseline gap-x-2 text-sm">
                  <span className="font-semibold">{SUBJECT_KIND_LABEL[p.subject_kind]}</span>
                  <span className="text-xs text-ink-3">
                    weight <span className="tnum">{p.weight}%</span>
                  </span>
                  <span className="tnum ml-auto font-semibold">{pct(p.estimate)}</span>
                </div>
                <SoftBar
                  segments={[{ value: p.estimate, tone: p.below_floor ? "warning" : "primary" }]}
                  max={100}
                  marker={readiness.part_floor}
                />
                {p.below_floor ? (
                  <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-warning">
                    <AlertTriangle aria-hidden className="size-3.5" />
                    {STATUS.belowFloor}. Each part needs at least {readiness.part_floor}%.
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-ink-2">
            Dark line: the {readiness.part_floor}% floor every part must reach.
          </p>
        </div>
      ) : null}
      <details className="group mt-3 pt-1">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-sm font-semibold [&::-webkit-details-marker]:hidden">
          <ChevronRight aria-hidden className="motion-state size-4 transition-transform group-open:rotate-90" />
          How it&apos;s calculated
        </summary>
        <div className="flex max-w-[60ch] flex-col gap-2 pb-1 text-sm text-ink-2">
          <p>
            Based on {num(readiness.evidence.exams)} exams and {num(readiness.evidence.answers)} answers in your track. Recent
            Mock Board Exams count most.
          </p>
          <p>{READINESS_DISCLAIMER}</p>
        </div>
      </details>
      {footnote}
    </>
  );
}
