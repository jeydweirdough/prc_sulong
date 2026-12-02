"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Clock } from "lucide-react";
import { useOverview } from "@/features/overview/api/overview";
import { ACTIONS, MODE_LABEL, TERMS } from "@/shared/content";
import { countdown } from "@/shared/lib/format";
import { useCountdown } from "@/shared/lib/use-countdown";
import { buttonVariants } from "@/shared/ui/button";
import { cn } from "@/shared/lib/utils";

/** Persistent "Exam in progress" strip on learner pages while an attempt is live. Home shows the full card instead. */
export function ExamInProgressStrip() {
  const pathname = usePathname();
  // Home (Next Step card) and Exam Selection (resume strip) show their own in-content version.
  const hasOwn = pathname === "/home" || pathname === "/exams";
  const { data } = useOverview();
  const step = data?.overview.next_step;
  const attempt = step?.kind === "resume" ? step.attempt : null;
  const remaining = useCountdown(attempt?.server_now, attempt?.deadline_at, data?.receivedAt);
  if (!attempt || hasOwn) return null;
  const label = `${MODE_LABEL[attempt.mode]}${attempt.subject ? ` · ${attempt.subject}` : ""}`;
  return (
    <div className="border-b border-line bg-primary-soft">
      <Link
        href={`/attempts/${attempt.id}`}
        className="mx-auto flex max-w-[1160px] items-center gap-3 px-4 py-2 md:px-6"
        aria-label={`${TERMS.examInProgress}: ${label}${remaining != null ? `, ${countdown(remaining)} left` : ""}. ${ACTIONS.resumeExam}.`}
      >
        <Clock aria-hidden className="size-5 shrink-0 text-primary" />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">{TERMS.examInProgress}</span>
          <span className="block truncate text-xs text-ink-2">
            {label}
            {remaining != null ? (
              <>
                {" · "}
                <span className="tnum">{countdown(remaining)}</span> left
              </>
            ) : null}
          </span>
        </span>
        <span className={cn(buttonVariants({ variant: "primary", size: "md" }), "pointer-events-none")}>
          {ACTIONS.resumeExam}
        </span>
      </Link>
    </div>
  );
}
