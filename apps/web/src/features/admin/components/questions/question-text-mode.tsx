"use client";

import * as React from "react";
import { AlertTriangle, Check, ClipboardCopy } from "lucide-react";
import { useCompetencies } from "@/features/admin/api/admin";
import { useDebounced } from "@/features/admin/components/common";
import type { QuestionForm } from "@/features/admin/lib/question-schema";
import {
  AI_SINGLE_PROMPT,
  applyParsedToForm,
  buildAiPrompt,
  parseSingleQuestion,
  SINGLE_TEXT_EXAMPLE,
  type TextCatalog,
} from "@/features/admin/lib/question-text-format";
import { Button } from "@/shared/ui/button";
import { Details } from "@/shared/ui/disclosure";
import { TextArea } from "@/shared/ui/field";
import { Skeleton } from "@/shared/ui/skeleton";
import { EmptyState } from "@/shared/ui/states";
import { cn } from "@/shared/lib/utils";
import { EDITOR_TEXT_COPY as C, IMPORT_TEXT_COPY as T } from "@/shared/content";
import {
  jumpToLine,
  ParsedQuestionCard,
  TextIssueList,
} from "./parsed-question-card";
import { usePromptCatalog } from "./question-text-import";

export const EDITOR_SYNC_MS = 250;

/**
 * C07 Question Editor, text mode: one question in the import's text format, a live preview and
 * the issues with line numbers. The editor owns the text and copies it into the form (see
 * QuestionEditor); this component shows what was read, including codes that don't match the catalog.
 */
export function QuestionTextMode({
  text,
  onTextChange,
  onBlur,
  form,
  catalog,
  errors,
  edited,
}: {
  /** null while subjects and topics load (the codes can't be written yet). */
  text: string | null;
  onTextChange: (text: string) => void;
  onBlur: () => void;
  form: QuestionForm;
  catalog: TextCatalog;
  /** Save validation messages (the form fields aren't on screen in this mode). */
  errors: string[];
  /** The admin has typed in the text since entering text mode. */
  edited: boolean;
}) {
  const ref = React.useRef<HTMLTextAreaElement>(null);
  const debounced = useDebounced(text ?? "", EDITOR_SYNC_MS);
  const parsed = React.useMemo(
    () => parseSingleQuestion(debounced),
    [debounced],
  );
  const q = parsed.question;

  // Codes in the text that aren't in the catalog: competencies are checked once the text's topic has loaded them.
  const textTopicId = q
    ? applyParsedToForm(form, q, catalog, debounced).form.topic_id
    : "";
  const textCompetencies = useCompetencies(
    q?.competency_code ? textTopicId || null : null,
  );
  const codeIssues = React.useMemo(
    () =>
      q
        ? applyParsedToForm(
            form,
            q,
            { ...catalog, competencies: textCompetencies.data },
            debounced,
          ).issues
        : [],
    [form, q, catalog, textCompetencies.data, debounced],
  );
  const issues = React.useMemo(
    () => [...parsed.issues, ...codeIssues].sort((a, b) => a.line - b.line),
    [parsed.issues, codeIssues],
  );

  const prompt = usePromptCatalog();
  const [copyStatus, setCopyStatus] = React.useState<string | null>(null);
  async function copyPrompt() {
    const noCodes = prompt.catalog.length === 0;
    try {
      await navigator.clipboard.writeText(
        buildAiPrompt(prompt.catalog, AI_SINGLE_PROMPT),
      );
      setCopyStatus(noCodes ? T.promptCopiedNoCodes : T.promptCopied);
    } catch {
      setCopyStatus(T.promptCopyFailed);
    }
  }

  const status = parsed.blocking
    ? { tone: "warning" as const, text: C.blocked }
    : issues.length
      ? { tone: "info" as const, text: C.incomplete(issues.length) }
      : { tone: "success" as const, text: edited ? C.synced : C.matches };

  return (
    // Side by side once the card itself is wide enough (the editor's Actions column takes room on laptops).
    <div className="@container">
      <div className="grid items-start gap-5 @3xl:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-1.5">
          <label htmlFor="qe-text" className="text-sm font-semibold">
            {C.editorLabel}
          </label>
          <p id="qe-text-hint" className="text-xs text-ink-2">
            {C.editorHint}
          </p>
          {text === null ? (
            <div aria-busy="true" aria-label={C.loading}>
              <Skeleton className="h-[360px] w-full" />
            </div>
          ) : (
            <TextArea
              ref={ref}
              id="qe-text"
              value={text}
              onChange={(e) => onTextChange(e.target.value)}
              onBlur={onBlur}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              wrap="soft"
              aria-describedby="qe-text-hint qe-text-status"
              placeholder={SINGLE_TEXT_EXAMPLE.split("\n")
                .slice(0, 4)
                .join("\n")}
              className="min-h-[360px] resize-y font-mono text-sm leading-6 @3xl:min-h-[480px]"
            />
          )}
          <p
            id="qe-text-status"
            role="status"
            className={cn(
              "flex items-start gap-1.5 text-xs font-semibold",
              status.tone === "warning"
                ? "text-warning"
                : status.tone === "success"
                  ? "text-success"
                  : "text-ink-2",
            )}
          >
            {status.tone === "success" ? (
              <Check aria-hidden className="mt-px size-4 shrink-0" />
            ) : status.tone === "warning" ? (
              <AlertTriangle aria-hidden className="mt-px size-4 shrink-0" />
            ) : null}
            {text === null ? C.loading : status.text}
          </p>

          {errors.length ? (
            <div
              role="alert"
              className="mt-1 rounded-control bg-danger-soft px-3 py-2 text-sm text-danger-deep"
            >
              <p className="font-semibold">{C.fixBeforeSaving}</p>
              <ul className="mt-1 list-disc pl-5">
                {errors.map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
            </div>
          ) : null}

          <Details
            label={C.formatHelp}
            openLabel={C.formatHelpOpen}
            className="mt-1"
          >
            <div className="flex flex-col gap-2">
              <p className="text-xs text-ink-2">{C.formatHelpIntro}</p>
              <pre className="overflow-x-auto rounded-control bg-surface-2 p-3 font-mono text-xs leading-5 whitespace-pre">
                {SINGLE_TEXT_EXAMPLE}
              </pre>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <Button
                  variant="secondary"
                  onClick={copyPrompt}
                  loading={prompt.loading}
                  aria-describedby="qe-prompt-hint"
                >
                  {!prompt.loading ? <ClipboardCopy aria-hidden /> : null}
                  {C.copyPrompt}
                </Button>
              </div>
              <p id="qe-prompt-hint" className="text-xs text-ink-2">
                {C.copyPromptHint}
              </p>
              {copyStatus ? (
                <p
                  role="status"
                  className="rounded-control bg-primary-soft px-3 py-2 text-sm text-ink"
                >
                  {copyStatus}
                </p>
              ) : null}
            </div>
          </Details>
        </div>

        <div
          className="flex min-w-0 flex-col gap-3 @3xl:sticky @3xl:top-20"
          aria-labelledby="qe-text-preview"
        >
          <h3 id="qe-text-preview" className="text-sm font-bold">
            {C.previewTitle}
          </h3>
          {q ? (
            <ParsedQuestionCard q={q} as="div" />
          ) : (
            <EmptyState>{C.previewEmpty}</EmptyState>
          )}
          <TextIssueList
            issues={issues}
            onJump={(line) => jumpToLine(ref.current, line)}
          />
        </div>
      </div>
    </div>
  );
}
