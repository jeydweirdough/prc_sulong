import Link from "next/link";
import { BookOpen, GraduationCap, RotateCcw, Zap, type LucideIcon } from "lucide-react";
import type { AttemptSummary, ExamMode } from "@sulong/contracts";
import { attemptStatus } from "@/features/exams/components/exam-activity-row";
import { ACTIONS, MODE_LABEL } from "@/shared/content";
import { ofCount, pct, shortDate } from "@/shared/lib/format";
import { StatusTag } from "@/shared/ui/status-tag";
import { Pill, Tile, smallButton } from "@/shared/ui/kit";

const MODE_ICON: Record<ExamMode, LucideIcon> = {
  practice: BookOpen,
  challenge: Zap,
  mock_board: GraduationCap,
  review: RotateCcw,
};

/**
 * One attempt as a "booking history" row: mode tile, title, subject and date, a text status,
 * the score pill and a small action. The title opens Exam Results (or the live exam).
 */
export function HistoryRow({ attempt }: { attempt: AttemptSummary }) {
  const status = attemptStatus(attempt);
  const live = attempt.status === "in_progress";
  const href = live ? `/attempts/${attempt.id}` : `/attempts/${attempt.id}/results`;
  const when = attempt.submitted_at ?? attempt.started_at;
  const score = attempt.score_pct != null && attempt.mode !== "practice" ? pct(attempt.score_pct) : null;
  const figure = score ?? (attempt.mode === "practice" ? `${attempt.total} questions` : ofCount(attempt.answered, attempt.total));
  const title = MODE_LABEL[attempt.mode];
  return (
    <li className="flex items-center gap-3 py-3.5">
      <Tile icon={MODE_ICON[attempt.mode]} tone={live ? "solid" : "primary"} />
      <div className="min-w-0 flex-1">
        <Link href={href} className="relative block text-[0.9375rem] leading-snug font-semibold no-underline after:absolute after:-inset-y-3 after:inset-x-0 after:content-[''] hover:underline">
          {title}
        </Link>
        <p className="text-xs text-ink-3">
          {attempt.subject ?? attempt.exam_title} · {shortDate(when)}
        </p>
        <p className="mt-1.5">
          <StatusTag tone={status.tone}>{status.text}</StatusTag>
        </p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-2">
        <Pill tone={score ? "primary" : "neutral"}>{figure}</Pill>
        {live ? (
          <Link href={href} className={smallButton()} aria-label={`${ACTIONS.resumeExam}: ${title}`}>
            {ACTIONS.resumeExam}
          </Link>
        ) : (
          <Link href={`/attempts/${attempt.id}/review`} className={smallButton()} aria-label={`${ACTIONS.review} ${title}, ${shortDate(when)}`}>
            {ACTIONS.review}
          </Link>
        )}
      </div>
    </li>
  );
}
