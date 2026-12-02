import Link from "next/link";
import { ChevronRight } from "lucide-react";
import type { AttemptSummary } from "@sulong/contracts";
import { MODE_LABEL, STATUS } from "@/shared/content";
import { ofCount, pct, shortDate } from "@/shared/lib/format";
import { StatusTag } from "@/shared/ui/status-tag";

export function attemptStatus(a: AttemptSummary): { text: string; tone: "success" | "warning" | "neutral" | "primary" } {
  if (a.status === "in_progress") return { text: STATUS.inProgress, tone: "primary" };
  if (a.passed === true) return { text: STATUS.passed, tone: "success" };
  if (a.passed === false) return { text: STATUS.needsImprovement, tone: "warning" };
  return { text: STATUS.completed, tone: "neutral" };
}

/** Mode, subject, date, score and a text status. Links to Exam Results (or back into a live exam). */
export function ExamActivityRow({ attempt }: { attempt: AttemptSummary }) {
  const status = attemptStatus(attempt);
  const live = attempt.status === "in_progress";
  const href = live ? `/attempts/${attempt.id}` : `/attempts/${attempt.id}/results`;
  const when = attempt.submitted_at ?? attempt.started_at;
  const score = attempt.score_pct != null && attempt.mode !== "practice" ? pct(attempt.score_pct) : null;
  return (
    <li>
      <Link href={href} className="group flex min-h-14 items-center gap-3 py-2.5 no-underline">
        <span className="min-w-0 flex-1">
          <span className="block text-[0.9375rem] font-semibold group-hover:underline">{MODE_LABEL[attempt.mode]}</span>
          <span className="block text-xs text-ink-2">
            {attempt.subject ?? attempt.exam_title} · {shortDate(when)}
          </span>
        </span>
        <span className="flex flex-col items-end gap-0.5 text-right">
          <span className="measure text-[0.9375rem] whitespace-nowrap">
            {score ?? (attempt.mode === "practice" ? `${attempt.total} questions` : ofCount(attempt.answered, attempt.total))}
          </span>
          <StatusTag tone={status.tone}>{status.text}</StatusTag>
        </span>
        <ChevronRight aria-hidden className="size-4 text-ink-3" />
      </Link>
    </li>
  );
}
