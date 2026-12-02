import type { ExamCard } from "@sulong/contracts";
import { shortDate } from "@/shared/lib/format";

const PERIOD_WORD = { day: "today", week: "this week", month: "this month" } as const;

/** "2 of 3 left this month", or null when attempts are unlimited. Values come from the API. */
export function attemptsLine(exam: Pick<ExamCard, "attempts">): string | null {
  const a = exam.attempts;
  if (a.limit == null) return null;
  const left = Math.max(0, a.limit - a.used);
  const period = a.period ? ` ${PERIOD_WORD[a.period]}` : "";
  const reset = left === 0 && a.resets_at ? `. Next on ${shortDate(a.resets_at)}` : "";
  return `${left} of ${a.limit} left${period}${reset}`;
}
