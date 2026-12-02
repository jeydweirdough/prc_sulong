"use client";

import Link from "next/link";
import { useId } from "react";
import { ACTIONS, REASONS } from "@/shared/content";
import { Button } from "@/shared/ui/button";
import { DisabledReason } from "@/shared/ui/states";
import { SoftBar, Tile, smallButton } from "@/shared/ui/kit";

/** Topic, subject, accuracy and item count with a small Review action, as a soft list row. */
export function ReviewTopicItem({
  topic,
  subject,
  accuracyPct,
  count,
  countNoun = "questions",
  href = "/exams/review",
  offline = false,
}: {
  topic: string;
  subject: string;
  accuracyPct: number;
  count: number;
  countNoun?: string;
  href?: string;
  offline?: boolean;
}) {
  const reasonId = useId();
  return (
    <li className="flex min-h-16 items-center gap-3 py-3">
      <Tile tone="warning">{topic.charAt(0)}</Tile>
      <div className="min-w-0 flex-1">
        <div className="text-[0.9375rem] leading-snug font-semibold">{topic}</div>
        <div className="text-xs text-ink-3">{subject}</div>
        <div className="mt-0.5 text-xs text-ink-2">
          <span className="tnum font-semibold text-ink">{accuracyPct}%</span> accuracy · <span className="tnum">{count}</span> {countNoun}
        </div>
        <SoftBar segments={[{ value: accuracyPct, tone: "warning" }]} max={100} size="sm" className="mt-1.5 max-w-40" />
      </div>
      {offline ? (
        <div className="flex flex-col items-end gap-1">
          <Button variant="secondary" className={smallButton()} disabledReasonId={reasonId} aria-label={`${ACTIONS.review} ${topic}`}>
            {ACTIONS.review}
          </Button>
          <DisabledReason id={reasonId} icon="offline">
            {REASONS.needsConnection}
          </DisabledReason>
        </div>
      ) : (
        <Link href={href} className={smallButton()} aria-label={`${ACTIONS.review} ${topic}`}>
          {ACTIONS.review}
        </Link>
      )}
    </li>
  );
}
