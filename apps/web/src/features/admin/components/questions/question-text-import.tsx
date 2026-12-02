"use client";

import * as React from "react";
import { ClipboardCopy, FileUp } from "lucide-react";
import { useAllTopics, useSubjects } from "@/features/admin/api/admin";
import { useDebounced } from "@/features/admin/components/common";
import { IMPORT_LIMITS } from "@/features/admin/lib/csv-template";
import {
  buildAiPrompt,
  isReady,
  parseQuestionText,
  TEXT_FORMAT_EXAMPLE,
  toCsv,
  type PromptCatalogEntry,
} from "@/features/admin/lib/question-text-format";
import { jumpToLine, ParsedQuestionCard, TextIssueList } from "./parsed-question-card";
import { Button, textLinkClass } from "@/shared/ui/button";
import { TextArea } from "@/shared/ui/field";
import { Section, SectionHeader } from "@/shared/ui/section";
import { EmptyState } from "@/shared/ui/states";
import { cn } from "@/shared/lib/utils";
import { IMPORT_TEXT_COPY as T } from "@/shared/content";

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

/** Real subject and topic codes for the AI prompt (archived ones left out). Also used by the Question Editor. */
export function usePromptCatalog() {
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
  const jumpTo = (line: number) => jumpToLine(ref.current, line);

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
          <TextIssueList issues={parsed.issues} onJump={jumpTo} />

          {parsed.questions.length === 0 ? (
            <EmptyState>{T.previewEmpty}</EmptyState>
          ) : (
            <ol className="flex flex-col gap-3" aria-label={T.previewTitle}>
              {parsed.questions.map((q, i) => (
                <ParsedQuestionCard key={`${q.line}-${i}`} q={q} />
              ))}
            </ol>
          )}
        </div>
      </Section>
    </div>
  );
}
