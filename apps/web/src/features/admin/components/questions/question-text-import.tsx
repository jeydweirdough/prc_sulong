"use client";

import * as React from "react";
import { AlertTriangle, Check, ClipboardCopy, FileUp } from "lucide-react";
import { useAllTopics, useSubjects } from "@/features/admin/api/admin";
import { useDebounced } from "@/features/admin/components/common";
import { IMPORT_LIMITS } from "@/features/admin/lib/csv-template";
import {
  buildAiPrompt,
  isReady,
  parseQuestionText,
  TEXT_FORMAT_EXAMPLE,
  toCsv,
  type ParsedQuestion,
  type PromptCatalogEntry,
} from "@/features/admin/lib/question-text-format";
import { Button, textLinkClass } from "@/shared/ui/button";
import { TextArea } from "@/shared/ui/field";
import { Section, SectionHeader } from "@/shared/ui/section";
import { EmptyState } from "@/shared/ui/states";
import { StatusTag } from "@/shared/ui/status-tag";
import { cn } from "@/shared/lib/utils";
import { DIFFICULTY_LABEL, IMPORT_TEXT_COPY as T } from "@/shared/content";

const DRAFT_KEY = "sulong.admin.questionImport.text";

/** The pasted text, kept in sessionStorage so a refresh doesn't lose a long paste. Client-only (admin renders after the session loads). */
export function useTextDraft() {
  const [text, setText] = React.useState(() => {
    if (typeof window === "undefined") return "";
    try {
      return window.sessionStorage.getItem(DRAFT_KEY) ?? "";
    } catch {
      return "";
    }
  });
  React.useEffect(() => {
    try {
      if (text) window.sessionStorage.setItem(DRAFT_KEY, text);
      else window.sessionStorage.removeItem(DRAFT_KEY);
    } catch {
      /* storage full or blocked: the draft just isn't kept */
    }
  }, [text]);
  return [text, setText] as const;
}

/** Real subject and topic codes for the AI prompt (archived ones left out). */
function usePromptCatalog() {
  const subjects = useSubjects();
  const topics = useAllTopics();
  const catalog = React.useMemo<PromptCatalogEntry[]>(() => {
    const live = <X extends { status: string; sort_order: number }>(xs: X[] | undefined) =>
      (xs ?? []).filter((x) => x.status !== "archived").sort((a, b) => a.sort_order - b.sort_order);
    const all = live(topics.data);
    return live(subjects.data).map((s) => ({
      code: s.code,
      name: s.name,
      topics: all.filter((t) => t.subject_id === s.id).map((t) => ({ code: t.code, name: t.name })),
    }));
  }, [subjects.data, topics.data]);
  return { catalog, loading: subjects.isPending || topics.isPending, failed: subjects.isError || topics.isError };
}

/** C08 text mode: paste bracketed text, see a live preview, then send it through the CSV validation. */
export function QuestionTextImport({
  text,
  onTextChange,
  onCheck,
  checking,
  checked,
  error,
}: {
  text: string;
  onTextChange: (text: string) => void;
  onCheck: (file: File) => void;
  checking: boolean;
  /** A server report is showing (the check button steps down to secondary). */
  checked: boolean;
  error: React.ReactNode;
}) {
  const ref = React.useRef<HTMLTextAreaElement>(null);
  const debounced = useDebounced(text, 250);
  const parsed = React.useMemo(() => parseQuestionText(debounced), [debounced]);
  const ready = parsed.questions.filter(isReady).length;
  const [localError, setLocalError] = React.useState<string | null>(null);
  const [copyStatus, setCopyStatus] = React.useState<string | null>(null);
  const prompt = usePromptCatalog();

  async function copyPrompt() {
    const noCodes = prompt.catalog.length === 0;
    try {
      await navigator.clipboard.writeText(buildAiPrompt(prompt.catalog));
      setCopyStatus(noCodes ? T.promptCopiedNoCodes : T.promptCopied);
    } catch {
      setCopyStatus(T.promptCopyFailed);
    }
  }

  function insertExample() {
    if (text.trim() && !window.confirm(T.confirmReplace)) return;
    onTextChange(TEXT_FORMAT_EXAMPLE);
    setLocalError(null);
  }

  /** Puts the caret on a line and scrolls the editor to it. */
  function jumpTo(line: number) {
    const ta = ref.current;
    if (!ta) return;
    const lines = ta.value.split("\n");
    let start = 0;
    for (let i = 0; i < line - 1 && i < lines.length; i++) start += lines[i].length + 1;
    ta.focus();
    ta.setSelectionRange(start, start + (lines[line - 1]?.length ?? 0));
    const lh = Number.parseFloat(getComputedStyle(ta).lineHeight) || 20;
    ta.scrollTop = Math.max(0, (line - 3) * lh);
  }

  function check(e: React.FormEvent) {
    e.preventDefault();
    // Parse the latest text, not the debounced copy.
    const { questions } = parseQuestionText(text);
    if (questions.length === 0) return setLocalError(T.noQuestions);
    if (questions.length > IMPORT_LIMITS.maxRows) return setLocalError(T.tooMany(IMPORT_LIMITS.maxRows));
    const file = new File([toCsv(questions)], "pasted-questions.csv", { type: "text/csv" });
    if (file.size > IMPORT_LIMITS.maxBytes) return setLocalError(T.tooLarge);
    setLocalError(null);
    onCheck(file);
  }

  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <Section aria-labelledby="imp-text">
        <SectionHeader id="imp-text" title={`1. ${T.editorTitle}`} />
        <form className="flex flex-col gap-3" onSubmit={check}>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Button variant="secondary" onClick={copyPrompt} loading={prompt.loading} aria-describedby="imp-prompt-hint">
              {!prompt.loading ? <ClipboardCopy aria-hidden /> : null}
              {T.copyPrompt}
            </Button>
            <button type="button" className={textLinkClass} onClick={insertExample}>
              {T.insertExample}
            </button>
            {text ? (
              <button
                type="button"
                className={cn(textLinkClass, "text-ink-2")}
                onClick={() => {
                  onTextChange("");
                  setLocalError(null);
                  ref.current?.focus();
                }}
              >
                {T.clear}
              </button>
            ) : null}
          </div>
          <p id="imp-prompt-hint" className="-mt-1 text-xs text-ink-2">
            {T.copyPromptHint}
          </p>
          {copyStatus ? (
            <p role="status" className="rounded-control bg-primary-soft px-3 py-2 text-sm text-ink">
              {copyStatus}
            </p>
          ) : null}

          <div className="flex flex-col gap-1.5">
            <label htmlFor="imp-text-input" className="text-sm font-semibold">
              {T.editorLabel}
            </label>
            <p id="imp-text-hint" className="text-xs text-ink-2">
              {T.editorHint}
            </p>
            <TextArea
              ref={ref}
              id="imp-text-input"
              value={text}
              onChange={(e) => {
                onTextChange(e.target.value);
                if (localError) setLocalError(null);
              }}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              wrap="soft"
              aria-describedby={localError ? "imp-text-hint imp-text-error" : "imp-text-hint"}
              aria-invalid={localError ? true : undefined}
              placeholder={TEXT_FORMAT_EXAMPLE.split("\n").slice(0, 7).join("\n")}
              className="min-h-[360px] resize-y font-mono text-sm leading-6 lg:min-h-[520px]"
            />
            {localError ? (
              <p id="imp-text-error" className="text-xs font-semibold text-danger">
                {localError}
              </p>
            ) : null}
            <p className="text-xs text-ink-3">{T.draftSaved}</p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" variant={checked ? "secondary" : "primary"} loading={checking} aria-describedby="imp-check-hint">
              {!checking ? <FileUp aria-hidden /> : null}
              {T.check}
            </Button>
            <span className="tnum text-sm font-semibold" aria-live="polite">
              {T.summary(ready, parsed.issues.length)}
            </span>
          </div>
          <p id="imp-check-hint" className="-mt-1 text-xs text-ink-2">
            {T.checkHint}
          </p>
          {error}
        </form>
      </Section>

      <Section aria-labelledby="imp-text-preview" className="lg:sticky lg:top-20">
        <SectionHeader id="imp-text-preview" title={T.previewTitle} meta={T.summary(ready, parsed.issues.length)} />
        <div className="flex flex-col gap-4 lg:max-h-[calc(100vh-11rem)] lg:overflow-y-auto lg:pr-1">
          {parsed.issues.length ? (
            <div>
              <h3 className="mb-1.5 text-sm font-bold">{T.issuesTitle}</h3>
              <ul className="flex flex-col">
                {parsed.issues.map((iss, i) => (
                  <li key={i}>
                    <button
                      type="button"
                      onClick={() => jumpTo(iss.line)}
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
          ) : null}

          {parsed.questions.length === 0 ? (
            <EmptyState>{T.previewEmpty}</EmptyState>
          ) : (
            <ol className="flex flex-col gap-3" aria-label={T.previewTitle}>
              {parsed.questions.map((q, i) => (
                <PreviewCard key={`${q.line}-${i}`} q={q} />
              ))}
            </ol>
          )}
        </div>
      </Section>
    </div>
  );
}

function PreviewCard({ q }: { q: ParsedQuestion }) {
  const ok = isReady(q);
  const difficulty = DIFFICULTY_LABEL[q.difficulty as keyof typeof DIFFICULTY_LABEL] ?? q.difficulty;
  return (
    <li className={cn("rounded-control border bg-surface p-3", ok ? "border-line" : "border-warning/50")}>
      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        <span className="tnum mr-1 font-bold">Q{q.number}</span>
        {q.subject_code ? <StatusTag icon={null}>{q.subject_code}</StatusTag> : null}
        {q.topic_code ? <StatusTag icon={null}>{q.topic_code}</StatusTag> : null}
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
    </li>
  );
}
