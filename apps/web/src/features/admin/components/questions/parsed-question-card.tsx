import { AlertTriangle, Check } from "lucide-react";
import { isReady, type ParsedQuestion, type TextIssue } from "@/features/admin/lib/question-text-format";
import { StatusTag } from "@/shared/ui/status-tag";
import { cn } from "@/shared/lib/utils";
import { DIFFICULTY_LABEL, IMPORT_TEXT_COPY as T } from "@/shared/content";

/**
 * Preview of one question read from the text format: codes, stem, choices with the correct one
 * marked, explanation, hint, tags, source and its problems. Used by Question Import (text mode,
 * one card per question in an <ol>) and the Question Editor's text mode (one card).
 */
export function ParsedQuestionCard({
  q,
  as: Tag = "li",
  className,
}: {
  q: ParsedQuestion;
  as?: "li" | "div";
  className?: string;
}) {
  const ok = isReady(q);
  const difficulty = DIFFICULTY_LABEL[q.difficulty as keyof typeof DIFFICULTY_LABEL] ?? q.difficulty;
  return (
    <Tag className={cn("rounded-control border bg-surface p-3", ok ? "border-line" : "border-warning/50", className)}>
      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        <span className="tnum mr-1 font-bold">Q{q.number}</span>
        {q.subject_code ? <StatusTag icon={null}>{q.subject_code}</StatusTag> : null}
        {q.topic_code ? <StatusTag icon={null}>{q.topic_code}</StatusTag> : null}
        {q.competency_code ? <StatusTag icon={null}>{q.competency_code}</StatusTag> : null}
        {difficulty ? <StatusTag icon={null}>{difficulty}</StatusTag> : null}
        <StatusTag tone={ok ? "success" : "warning"} icon={ok ? Check : AlertTriangle} className="ml-auto">
          {ok ? T.ready : T.needsFixes}
        </StatusTag>
      </div>
      <p className="font-semibold whitespace-pre-line">{q.stem || <span className="font-normal text-ink-3">No question text</span>}</p>
      {q.choices.length ? (
        <ul className="mt-2 flex flex-col gap-1">
          {q.choices.map((c) => {
            const correct = c.key === q.correct_key;
            return (
              <li
                key={c.key}
                className={cn(
                  "flex items-start gap-2 rounded-control border px-2.5 py-1.5 text-sm",
                  correct ? "border-success/40 bg-success-soft" : "border-transparent",
                )}
              >
                <span className="font-bold">{c.key}.</span>
                <span className="min-w-0 flex-1">{c.text || <span className="text-ink-3">Empty</span>}</span>
                {correct ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-success">
                    <Check aria-hidden className="size-4" strokeWidth={2.5} />
                    {T.correct}
                  </span>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
      {q.explanation ? (
        <p className="mt-2 text-sm whitespace-pre-line text-ink-2">
          <span className="font-semibold text-ink">{T.explanation}: </span>
          {q.explanation}
        </p>
      ) : null}
      {q.hint ? (
        <p className="mt-1 text-sm whitespace-pre-line text-ink-2">
          <span className="font-semibold text-ink">{T.hint}: </span>
          {q.hint}
        </p>
      ) : null}
      {q.tags.length || q.source ? (
        <p className="mt-1 text-xs text-ink-3">
          {q.tags.length ? `Tags: ${q.tags.join(", ")}` : ""}
          {q.tags.length && q.source ? " · " : ""}
          {q.source ? `Source: ${q.source}` : ""}
        </p>
      ) : null}
      {q.problems.length ? (
        <ul className="mt-2 flex flex-col gap-0.5 text-xs font-semibold text-warning">
          {q.problems.map((m, i) => (
            <li key={i}>{m}</li>
          ))}
        </ul>
      ) : null}
    </Tag>
  );
}

/** Puts the caret on a 1-based line of a textarea and scrolls it into view. */
export function jumpToLine(ta: HTMLTextAreaElement | null, line: number) {
  if (!ta) return;
  const lines = ta.value.split("\n");
  let start = 0;
  for (let i = 0; i < line - 1 && i < lines.length; i++) start += lines[i].length + 1;
  ta.focus();
  ta.setSelectionRange(start, start + (lines[line - 1]?.length ?? 0));
  const lh = Number.parseFloat(getComputedStyle(ta).lineHeight) || 20;
  ta.scrollTop = Math.max(0, (line - 3) * lh);
}

/** "Issues" list: each issue is a button that jumps to its line in the text. */
export function TextIssueList({ issues, onJump }: { issues: readonly TextIssue[]; onJump: (line: number) => void }) {
  if (!issues.length) return null;
  return (
    <div>
      <h3 className="mb-1.5 text-sm font-bold">{T.issuesTitle}</h3>
      <ul className="flex flex-col">
        {issues.map((iss, i) => (
          <li key={i}>
            <button
              type="button"
              onClick={() => onJump(iss.line)}
              className="motion-state flex min-h-11 w-full items-start gap-2 rounded-control px-2 py-2 text-left text-sm hover:bg-surface-2"
            >
              <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
              <span>
                <span className="tnum font-semibold text-primary underline underline-offset-2">{T.issueJump(iss.line)}</span>
                <span className="text-ink-2">: {iss.message}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
