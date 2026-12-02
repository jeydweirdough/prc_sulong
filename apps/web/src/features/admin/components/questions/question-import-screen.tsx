"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Download, FileUp, Upload } from "lucide-react";
import type { ImportCommitBody, ImportCommitResult, ImportPreview, ImportRowStatus } from "@sulong/contracts";
import { AdminPage, MutationFeedback, TableFrame, thead, errorText } from "@/features/admin/components/common";
import { COLUMN_NOTES, IMPORT_COLUMNS, IMPORT_LIMITS, REQUIRED_COLUMNS, downloadTemplate } from "@/features/admin/lib/csv-template";
import { API_BASE, ApiError, api, parseErrorBody } from "@/shared/lib/api";
import { qk } from "@/shared/lib/query";
import { Button } from "@/shared/ui/button";
import { Checkbox, FormError } from "@/shared/ui/field";
import { CollapsibleSection } from "@/shared/ui/disclosure";
import { Section, SectionHeader } from "@/shared/ui/section";
import { EmptyState } from "@/shared/ui/states";
import { StatusTag, type Tone } from "@/shared/ui/status-tag";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/ui/tabs";
import { ADMIN_TERMS, IMPORT_STATUS_LABEL, IMPORT_TEXT_COPY } from "@/shared/content";
import { QuestionTextImport, useTextDraft } from "./question-text-import";

const TONE: Record<ImportRowStatus, Tone> = { valid: "success", warning: "warning", error: "danger" };

type Mode = "csv" | "text";

/**
 * Multipart upload. The shared client sends JSON only, so this reuses its CSRF token and error parsing.
 * Text mode builds the same CSV in the browser and sends it through here too.
 */
async function uploadCsv(file: File): Promise<ImportPreview> {
  const form = new FormData();
  form.append("file", file);
  const send = async (token: string) =>
    fetch(`${API_BASE}/admin/questions/import`, {
      method: "POST",
      credentials: "include",
      headers: { Accept: "application/json", "X-CSRF-Token": token },
      body: form,
    });
  let res: Response;
  try {
    res = await send(await api.csrfToken());
    if (res.status === 403) {
      api.resetCsrf();
      res = await send(await api.csrfToken());
    }
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError(0, "network", "Network request failed");
  }
  const text = await res.text();
  let body: unknown = undefined;
  try {
    body = text ? JSON.parse(text) : undefined;
  } catch {
    body = text;
  }
  if (!res.ok) throw parseErrorBody(res.status, body);
  return body as ImportPreview;
}

/** C08 Question Import: upload a CSV (or paste text), read the validation report, then import the usable rows as Draft. */
export function QuestionImportScreen() {
  const qc = useQueryClient();
  const [file, setFile] = React.useState<File | null>(null);
  const [inputKey, setInputKey] = React.useState(0);
  const [localError, setLocalError] = React.useState<string | null>(null);
  const [filter, setFilter] = React.useState<ImportRowStatus | "all">("all");
  const [text, setText] = useTextDraft();
  // Reopen on the text editor when a pasted draft survived a refresh.
  const [mode, setMode] = React.useState<Mode>(() => (text ? "text" : "csv"));
  const preview = useMutation({ mutationFn: uploadCsv });
  const commit = useMutation({
    mutationFn: ({ importId, includeWarnings }: { importId: string; includeWarnings: boolean }) =>
      api.post<ImportCommitResult>(`/admin/questions/import/${importId}/commit`, { include_warnings: includeWarnings } satisfies ImportCommitBody),
    onSuccess: () => {
      if (mode === "text") setText("");
      void qc.invalidateQueries({ queryKey: ["admin", "questions", "list"] });
      void qc.invalidateQueries({ queryKey: qk.admin.overview });
      void qc.invalidateQueries({ queryKey: qk.admin.subjects });
    },
  });

  const rows = preview.data?.rows ?? [];
  const counts = { valid: 0, warning: 0, error: 0 } as Record<ImportRowStatus, number>;
  for (const r of rows) counts[r.status] = (counts[r.status] ?? 0) + 1;
  // Rows with warnings (possible duplicates) are imported only when the admin opts in.
  const [includeWarnings, setIncludeWarnings] = React.useState(false);
  const importable = counts.valid + (includeWarnings ? counts.warning : 0);
  const shown = filter === "all" ? rows : rows.filter((r) => r.status === filter);

  function onFile(f: File | null) {
    setFile(f);
    setLocalError(null);
    preview.reset();
    commit.reset();
    if (f && f.size > IMPORT_LIMITS.maxBytes) setLocalError("This file is larger than 5 MB. Split it into smaller files.");
  }

  /** Each method has its own report: switching clears the current one. */
  function switchMode(m: Mode) {
    setMode(m);
    onFile(null);
    setFilter("all");
    setIncludeWarnings(false);
  }

  function checkText(f: File) {
    setFilter("all");
    setIncludeWarnings(false);
    commit.reset();
    preview.mutate(f);
  }

  const results = (
    <>
      {preview.data ? (
        <Section aria-labelledby="imp-report">
          <SectionHeader id="imp-report" title="2. Validation report" meta={`${rows.length} rows`} />
          <p className="mb-3 text-sm text-ink-2" role="status">
            {counts.valid} valid, {counts.warning} with warnings, {counts.error} with errors. Rows with warnings (for example a possible duplicate) are skipped
            unless you choose to include them; rows with errors are always skipped.
          </p>
          <div role="group" aria-label="Show rows" className="mb-3 flex flex-wrap gap-2">
            {(["all", "valid", "warning", "error"] as const).map((s) => (
              <Button key={s} size="md" variant={filter === s ? "primary" : "secondary"} aria-pressed={filter === s} onClick={() => setFilter(s)}>
                {s === "all" ? `All (${rows.length})` : `${IMPORT_STATUS_LABEL[s]} (${counts[s]})`}
              </Button>
            ))}
          </div>
          {shown.length === 0 ? (
            <EmptyState>No rows with this status.</EmptyState>
          ) : (
            <TableFrame>
              <div className="max-h-[560px] overflow-y-auto">
                <Table>
                  <TableCaption>
                    {mode === "csv"
                      ? "Validation result for each CSV row. Row numbers exclude the header."
                      : "Validation result for each pasted question, numbered in the order pasted."}
                  </TableCaption>
                  <TableHeader className={`${thead} sticky top-0 z-10`}>
                    <tr>
                      <TableHead scope="col" className="w-16 text-right">Row</TableHead>
                      <TableHead scope="col">Status</TableHead>
                      <TableHead scope="col" className="w-[38%]">Question</TableHead>
                      <TableHead scope="col">Messages</TableHead>
                    </tr>
                  </TableHeader>
                  <TableBody>
                    {shown.map((r) => (
                      <TableRow key={r.row}>
                        <TableHead scope="row" className="text-right font-normal text-ink">
                          {r.row}
                        </TableHead>
                        <TableCell>
                          <StatusTag tone={TONE[r.status]}>{IMPORT_STATUS_LABEL[r.status]}</StatusTag>
                        </TableCell>
                        <TableCell>
                          <span className="line-clamp-2">{r.data.stem || <span className="text-ink-3">No stem</span>}</span>
                          <span className="block text-xs text-ink-3">
                            {r.data.subject_code || "?"} / {r.data.topic_code || "?"} · {r.data.choices.length} choices · answer {r.data.correct_key || "?"}
                            {r.data.tags?.length ? ` · tags: ${r.data.tags.join(", ")}` : ""}
                          </span>
                        </TableCell>
                        <TableCell>
                          {r.messages.length ? (
                            <ul className="flex flex-col gap-0.5 text-xs">
                              {r.messages.map((m, i) => (
                                <li key={i}>{m}</li>
                              ))}
                            </ul>
                          ) : (
                            <span className="text-xs text-ink-3">No issues</span>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </TableFrame>
          )}
        </Section>
      ) : null}

      {preview.data ? (
        <Section aria-labelledby="imp-commit">
          <SectionHeader id="imp-commit" title="3. Import" />
          {commit.isSuccess ? (
            <div className="flex flex-col gap-2">
              <MutationFeedback status="success" success={`Imported ${commit.data.imported} questions as Draft.`} />
              <div className="flex flex-wrap gap-2">
                <Button asChild variant="primary">
                  <Link href="/admin/questions?status=draft">Review drafts in the {ADMIN_TERMS.questionBank}</Link>
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => {
                    onFile(null);
                    setInputKey((k) => k + 1);
                  }}
                >
                  {mode === "csv" ? "Import another file" : "Paste more questions"}
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {counts.warning ? (
                <Checkbox
                  label={`Also import rows with warnings (${counts.warning})`}
                  checked={includeWarnings}
                  onChange={(e) => {
                    setIncludeWarnings(e.target.checked);
                    commit.reset();
                  }}
                />
              ) : null}
              <p className="text-sm text-ink-2" role="status">
                {importable
                  ? `${importable} of ${rows.length} rows will be imported as Draft. You can publish them from the ${ADMIN_TERMS.questionBank}.`
                  : counts.warning
                    ? "No valid rows. Include the rows with warnings, or fix the file and upload it again."
                    : "No rows can be imported. Fix the errors in your file and upload it again."}
              </p>
              <div>
                <Button
                  variant="primary"
                  loading={commit.isPending}
                  disabled={!importable}
                  onClick={() => preview.data && commit.mutate({ importId: preview.data.import_id, includeWarnings })}
                >
                  {!commit.isPending ? <Upload aria-hidden /> : null}
                  Import {importable} {importable === 1 ? "row" : "rows"} as Draft
                </Button>
              </div>
              <MutationFeedback status={commit.status} error={commit.error} />
            </div>
          )}
        </Section>
      ) : null}
    </>
  );

  return (
    <AdminPage
      title={ADMIN_TERMS.questionImport}
      description="Upload a CSV or paste questions as text, review every question, then import the usable ones as Draft. Nothing is imported until you confirm."
      actions={
        mode === "csv" ? (
        <Button variant="secondary" onClick={() => downloadTemplate()}>
          <Download aria-hidden /> Download template
        </Button>
        ) : null
      }
    >
      <Tabs value={mode} onValueChange={(v) => switchMode(v as Mode)}>
        <TabsList aria-label={IMPORT_TEXT_COPY.modesLabel}>
          <TabsTrigger value="csv" className="min-h-11">
            {IMPORT_TEXT_COPY.modeCsv}
          </TabsTrigger>
          <TabsTrigger value="text" className="min-h-11">
            {IMPORT_TEXT_COPY.modeText}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="csv">
          <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
            <div className="flex min-w-0 flex-col gap-5">
              <Section aria-labelledby="imp-upload">
                <SectionHeader id="imp-upload" title="1. Upload" />
                <form
                  className="flex flex-col gap-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!file) {
                      setLocalError("Choose a CSV file first.");
                      return;
                    }
                    if (localError) return;
                    setFilter("all");
                    commit.reset();
                    preview.mutate(file);
                  }}
                >
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="imp-file" className="text-sm font-semibold">
                      CSV file
                    </label>
                    <p id="imp-file-hint" className="text-xs text-ink-2">
                      UTF-8 CSV with a header row. Up to {IMPORT_LIMITS.maxRows.toLocaleString("en-PH")} rows and 5 MB.
                    </p>
                    <input
                      key={inputKey}
                      id="imp-file"
                      type="file"
                      accept=".csv,text/csv"
                      aria-describedby={localError ? "imp-file-hint imp-file-error" : "imp-file-hint"}
                      aria-invalid={localError ? true : undefined}
                      onChange={(e) => onFile(e.target.files?.[0] ?? null)}
                      className="min-h-11 border border-line bg-surface p-2 text-sm file:mr-3 file:min-h-9 file:border file:border-line file:bg-surface-2 file:px-3 file:font-semibold file:text-ink"
                    />
                    {localError ? (
                      <p id="imp-file-error" className="text-xs font-semibold text-danger">
                        {localError}
                      </p>
                    ) : null}
                  </div>
                  <div>
                    <Button type="submit" variant={preview.data ? "secondary" : "primary"} loading={preview.isPending}>
                      {!preview.isPending ? <FileUp aria-hidden /> : null}
                      Validate file
                    </Button>
                  </div>
                  {preview.isError ? <FormError message={errorText(preview.error)} /> : null}
                </form>
              </Section>
              {results}
            </div>

            <CollapsibleSection
              className="self-start xl:sticky xl:top-20"
              title="Expected columns"
              summary="Column names, order and which are required"
              rememberKey="admin.import.columns"
            >
              <p className="mb-2 text-sm text-ink-2">
                In this order. Column names are not case-sensitive. Up to six choices (choice_a to choice_f); tags are separated by semicolons.
              </p>
              <Table>
                <TableCaption>CSV columns accepted by the import</TableCaption>
                <TableHeader className={thead}>
                  <tr>
                    <TableHead scope="col">Column</TableHead>
                    <TableHead scope="col">Notes</TableHead>
                  </tr>
                </TableHeader>
                <TableBody>
                  {IMPORT_COLUMNS.map((c) => (
                    <TableRow key={c}>
                      <TableHead scope="row" className="font-normal">
                        <code className="text-xs font-semibold text-ink">{c}</code>
                        <span className="block text-xs text-ink-3">{REQUIRED_COLUMNS.includes(c) ? "Required" : "Optional"}</span>
                      </TableHead>
                      <TableCell className="text-xs text-ink-2">{COLUMN_NOTES[c]}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CollapsibleSection>
          </div>
        </TabsContent>

        <TabsContent value="text" className="flex flex-col gap-5">
          <QuestionTextImport
            text={text}
            onTextChange={(t) => {
              setText(t);
              if (commit.isSuccess) commit.reset();
            }}
            onCheck={checkText}
            checking={preview.isPending}
            checked={Boolean(preview.data)}
            error={preview.isError ? <FormError message={errorText(preview.error)} /> : null}
          />
          {results}
        </TabsContent>
      </Tabs>
    </AdminPage>
  );
}
