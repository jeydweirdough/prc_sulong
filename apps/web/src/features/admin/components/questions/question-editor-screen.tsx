"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Archive, Plus, Send, Save, Trash2 } from "lucide-react";
import type {
  AdminQuestionDetail,
  DuplicateMatch,
  QuestionBody,
} from "@sulong/contracts";
import type { AdminCompetency } from "@sulong/contracts";
import {
  adminQueryDefaults,
  useAdminQuery,
  useAllTopics,
  useCompetencies,
  useSubjects,
  useTopics,
} from "@/features/admin/api/admin";
import {
  AdminPage,
  ConfirmDialog,
  ContentStatusTag,
  MutationFeedback,
  fieldErrors,
} from "@/features/admin/components/common";
import { useUnsavedChanges } from "@/features/admin/hooks/use-unsaved-changes";
import { TagInput } from "./tag-input";
import { EDITOR_SYNC_MS, QuestionTextMode } from "./question-text-mode";
import {
  CHOICE_KEYS,
  MAX_CHOICES,
  MAX_TAG_LENGTH,
  MAX_TAGS,
  MIN_CHOICES,
  emptyQuestionForm,
  reletter,
  validateQuestion,
  type QuestionForm,
} from "@/features/admin/lib/question-schema";
import {
  applyParsedToForm,
  formToTextInput,
  parseSingleQuestion,
  questionToText,
  type TextCatalog,
} from "@/features/admin/lib/question-text-format";
import { api } from "@/shared/lib/api";
import { qk } from "@/shared/lib/query";
import { longDate, shortDate } from "@/shared/lib/format";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/shared/ui/dialog";
import {
  Field,
  NativeSelect,
  TextArea,
  TextInput,
  FormError,
} from "@/shared/ui/field";
import { Oval } from "@/shared/ui/oval";
import { Section, SectionHeader } from "@/shared/ui/section";
import { Skeleton } from "@/shared/ui/skeleton";
import { EmptyState, ErrorState } from "@/shared/ui/states";
import { StatusTag } from "@/shared/ui/status-tag";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/ui/tabs";
import {
  ADMIN_FEEDBACK,
  ADMIN_TERMS,
  DIFFICULTY_LABEL,
  EDITOR_TEXT_COPY,
} from "@/shared/content";

type EditorMode = "form" | "text";
const MODE_KEY = "sulong.editor.mode";

/** Form or Text, remembered on this device. Client-only (admin renders after the session loads). */
function useEditorMode() {
  const [mode, setMode] = React.useState<EditorMode>(() => {
    if (typeof window === "undefined") return "form";
    try {
      return window.localStorage.getItem(MODE_KEY) === "text" ? "text" : "form";
    } catch {
      return "form";
    }
  });
  const set = React.useCallback((next: EditorMode) => {
    setMode(next);
    try {
      window.localStorage.setItem(MODE_KEY, next);
    } catch {
      /* storage blocked: the choice just isn't kept */
    }
  }, []);
  return [mode, set] as const;
}

/** Save validation messages as a list (text mode has no fields to show them on). */
function errorList(errors: Record<string, string>): string[] {
  return Object.entries(errors).map(([k, m]) => {
    const n = /^choices\.(\d+)$/.exec(k);
    return n
      ? `Choice ${CHOICE_KEYS[Number(n[1])] ?? Number(n[1]) + 1}: ${m}`
      : m;
  });
}

type Feedback = {
  status: "idle" | "pending" | "success" | "error";
  error?: unknown;
  /** A client-side error to show as is. */
  message?: string;
  success?: string;
};

function formFromDetail(d: AdminQuestionDetail): QuestionForm {
  const v = d.current;
  return {
    subject_id: d.subject_id,
    topic_id: d.topic_id,
    competency_id: d.competency_id,
    difficulty: d.difficulty,
    stem: v?.stem ?? d.stem,
    choices:
      v?.choices.map((c) => ({ key: c.key, text: c.text })) ??
      emptyQuestionForm().choices,
    correct_key: v?.correct_key ?? "",
    explanation: v?.explanation ?? "",
    hint: v?.hint ?? "",
    source: v?.source ?? "",
    tags: d.tags ?? [],
  };
}

/** C07 Question Editor route entry: loads the question (or starts a blank one). */
export function QuestionEditorScreen({ id }: { id?: string }) {
  const detail = useAdminQuery<AdminQuestionDetail>(
    qk.admin.question(id ?? "new"),
    `/admin/questions/${id}`,
    { enabled: Boolean(id) },
  );
  if (id && detail.isPending) {
    return (
      <AdminPage title={ADMIN_TERMS.questionEditor}>
        <div
          aria-busy="true"
          aria-label="Loading question"
          className="flex flex-col gap-3"
        >
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      </AdminPage>
    );
  }
  if (id && detail.isError) {
    return (
      <AdminPage title={ADMIN_TERMS.questionEditor}>
        <ErrorState
          message={ADMIN_FEEDBACK.loadFailed("this question")}
          error={detail.error}
          onRetry={() => detail.refetch()}
          retrying={detail.isRefetching}
        />
      </AdminPage>
    );
  }
  return (
    <QuestionEditor key={id ?? "new"} detail={id ? detail.data : undefined} />
  );
}

function QuestionEditor({ detail }: { detail?: AdminQuestionDetail }) {
  const router = useRouter();
  const qc = useQueryClient();
  const [current, setCurrent] = React.useState<AdminQuestionDetail | undefined>(
    detail,
  );
  const initial = React.useMemo(
    () => (detail ? formFromDetail(detail) : emptyQuestionForm()),
    [detail],
  );
  const [form, setForm] = React.useState<QuestionForm>(initial);
  const [baseline, setBaseline] = React.useState(() => JSON.stringify(initial));
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [feedback, setFeedback] = React.useState<Feedback>({ status: "idle" });
  const [matches, setMatches] = React.useState<DuplicateMatch[]>([]);
  const [dupOpen, setDupOpen] = React.useState(false);
  const [checkedStem, setCheckedStem] = React.useState<string>("");
  const [archiveOpen, setArchiveOpen] = React.useState(false);

  const subjects = useSubjects();
  const topics = useTopics(form.subject_id || null);
  const competencies = useCompetencies(form.topic_id || null);
  const allTopics = useAllTopics();

  // Text mode: `draft` is the text being edited and the last text copied into the form.
  // null means the text is written fresh from the form (on entering text mode).
  const [mode, setMode] = useEditorMode();
  const [draft, setDraft] = React.useState<{
    text: string;
    synced: string;
  } | null>(null);
  const syncTimer = React.useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const latestText = React.useRef<string | null>(null);
  React.useEffect(() => () => clearTimeout(syncTimer.current), []);
  const catalog = React.useMemo<TextCatalog>(
    () => ({
      subjects: subjects.data ?? [],
      topics: allTopics.data ?? [],
      competencies: competencies.data,
    }),
    [subjects.data, allTopics.data, competencies.data],
  );
  const catalogReady = Boolean(
    subjects.data &&
    allTopics.data &&
    (!form.competency_id || competencies.data),
  );
  const written = React.useMemo(
    () =>
      catalogReady ? questionToText(formToTextInput(form, catalog)) : null,
    [catalogReady, form, catalog],
  );
  const text = draft?.text ?? written;
  const textUnsynced = draft !== null && draft.text !== draft.synced;

  const dirty = JSON.stringify(form) !== baseline || textUnsynced;
  useUnsavedChanges(dirty);

  const id = current?.id;
  const status = current?.status ?? "draft";

  const accept = (res: AdminQuestionDetail) => {
    setCurrent(res);
    const f = formFromDetail(res);
    setForm(f);
    setBaseline(JSON.stringify(f));
    qc.setQueryData(qk.admin.question(res.id), res);
    void qc.invalidateQueries({ queryKey: ["admin", "questions", "list"] });
    void qc.invalidateQueries({ queryKey: qk.admin.overview });
  };

  const save = useMutation({
    mutationFn: (body: QuestionBody) =>
      id
        ? api.put<AdminQuestionDetail>(`/admin/questions/${id}`, body)
        : api.post<AdminQuestionDetail>("/admin/questions", body),
  });
  const setStatus = useMutation({
    mutationFn: ({
      qid,
      action,
    }: {
      qid: string;
      action: "publish" | "archive";
    }) => api.post<AdminQuestionDetail>(`/admin/questions/${qid}/${action}`),
  });
  const busy = save.isPending || setStatus.isPending;

  /** Competencies of a topic from the query cache, fetched when needed (same request as useCompetencies). */
  const competenciesOf = (topicId: string) =>
    qc.fetchQuery({
      ...adminQueryDefaults,
      queryKey: qk.admin.competencies(topicId),
      queryFn: ({ signal }) =>
        api.get<AdminCompetency[]>(`/admin/topics/${topicId}/competencies`, {
          signal,
        }),
    });

  /**
   * Reads the text into the form. Blocking issues (no question, several, unreadable lines) keep the
   * last good form; anything else is copied, codes unknown to the catalog leave their field as it was.
   * Returns the new form, or null when the text was not applied.
   */
  function readText(
    value: string,
    base: QuestionForm,
    comps?: AdminCompetency[],
  ): QuestionForm | null {
    const r = parseSingleQuestion(value);
    if (r.blocking || !r.question) return null;
    return applyParsedToForm(
      base,
      r.question,
      { ...catalog, competencies: comps ?? catalog.competencies },
      value,
    ).form;
  }

  function onTextChange(value: string) {
    latestText.current = value;
    setDraft((d) => ({ text: value, synced: d?.synced ?? written ?? "" }));
    clearTimeout(syncTimer.current);
    syncTimer.current = setTimeout(() => void syncText(value), EDITOR_SYNC_MS);
  }

  async function syncText(value: string) {
    const r = parseSingleQuestion(value);
    if (r.blocking || !r.question) return;
    // The competency is matched against the text's topic, which may not be loaded yet.
    const topicId = applyParsedToForm(form, r.question, catalog, value).form
      .topic_id;
    let comps: AdminCompetency[] | undefined;
    if (r.question.competency_code && topicId) {
      try {
        comps = await competenciesOf(topicId);
      } catch {
        comps = undefined;
      }
    }
    // A newer edit (or leaving text mode) superseded this one.
    if (latestText.current !== value) return;
    setDraft((d) => (d && d.text === value ? { ...d, synced: value } : d));
    setForm((f) => readText(value, f, comps) ?? f);
    setErrors({});
  }

  /** In text mode, copies the latest text into the form now. Null when the text has blocking issues. */
  function flushText(): QuestionForm | null {
    if (mode !== "text" || !draft) return form;
    clearTimeout(syncTimer.current);
    const next = readText(draft.text, form);
    if (!next) return null;
    setForm(next);
    setDraft({ ...draft, synced: draft.text });
    return next;
  }

  function switchMode(next: EditorMode) {
    if (next === mode) return;
    if (next === "form" && draft) {
      if (!flushText() && !window.confirm(EDITOR_TEXT_COPY.confirmLeaveText))
        return;
    }
    // Entering text mode writes the text fresh from the form.
    clearTimeout(syncTimer.current);
    latestText.current = null;
    setDraft(null);
    setMode(next);
  }

  const update = <K extends keyof QuestionForm>(k: K, v: QuestionForm[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    if (errors[k as string])
      setErrors(({ [k as string]: _drop, ...rest }) => rest);
  };

  /** Saves when needed. Returns the saved detail, or null when validation or the request failed. */
  async function persist(
    kind: "draft" | "publish",
    values: QuestionForm,
  ): Promise<AdminQuestionDetail | null> {
    const r = validateQuestion(values, kind);
    if (!r.ok) {
      setErrors(r.fields);
      setFeedback({ status: "error", error: null });
      focusFirstError(r.fields);
      return null;
    }
    setErrors({});
    if (current && JSON.stringify(values) === baseline) return current;
    try {
      const res = await save.mutateAsync(r.body);
      accept(res);
      return res;
    } catch (e) {
      setErrors(fieldErrors(e));
      setFeedback({ status: "error", error: e });
      return null;
    }
  }

  /** The values to save: in text mode the latest text is read first. Null (with feedback) when it can't be read. */
  function valuesToSave(): QuestionForm | null {
    const values = flushText();
    if (!values) {
      setErrors({});
      setFeedback({
        status: "error",
        error: null,
        message: EDITOR_TEXT_COPY.textHasIssues,
      });
    }
    return values;
  }

  async function onSaveDraft() {
    const values = valuesToSave();
    if (!values) return;
    if (current && JSON.stringify(values) === baseline) {
      setFeedback({ status: "success", success: "No changes to save." });
      return;
    }
    setFeedback({ status: "pending" });
    const wasNew = !current;
    const res = await persist("draft", values);
    if (!res) return;
    setFeedback({
      status: "success",
      success: wasNew
        ? "Draft saved as version 1."
        : `Saved as version ${res.version}.`,
    });
    if (wasNew) router.replace(`/admin/questions/${res.id}`);
  }

  async function onPublish() {
    const values = valuesToSave();
    if (!values) return;
    setFeedback({ status: "pending" });
    const wasNew = !current;
    const saved = await persist("publish", values);
    if (!saved) return;
    try {
      const res = await setStatus.mutateAsync({
        qid: saved.id,
        action: "publish",
      });
      accept(res);
      setFeedback({
        status: "success",
        success: `Published version ${res.version}. Learners can now see it in exams.`,
      });
      if (wasNew) router.replace(`/admin/questions/${res.id}`);
    } catch (e) {
      // The API answers 422 { fields: { source } } when the saved version has no source:
      // show it on the field, not only in the summary.
      const fields = fieldErrors(e);
      if (Object.keys(fields).length) {
        setErrors(fields);
        focusFirstError(fields);
      }
      setFeedback({ status: "error", error: e });
      if (wasNew) router.replace(`/admin/questions/${saved.id}`);
    }
  }

  async function onArchive() {
    if (!id) return;
    try {
      const res = await setStatus.mutateAsync({ qid: id, action: "archive" });
      accept(res);
      setArchiveOpen(false);
      setFeedback({
        status: "success",
        success: "Archived. It no longer appears in new exams.",
      });
    } catch (e) {
      setFeedback({ status: "error", error: e });
    }
  }

  async function checkDuplicate() {
    const stem = (
      mode === "text" && draft
        ? (parseSingleQuestion(draft.text).question?.stem ?? "")
        : form.stem
    ).trim();
    if (!stem || stem === checkedStem) return;
    setCheckedStem(stem);
    try {
      const res = await api.post<{ matches: DuplicateMatch[] }>(
        "/admin/questions/check-duplicate",
        { stem, exclude_id: id ?? null },
      );
      setMatches(res.matches);
      setDupOpen(res.matches.length > 0);
    } catch {
      setMatches([]); // advisory only; never blocks saving
    }
  }

  function setChoices(next: { key: string; text: string }[], correct: string) {
    const r = reletter(next, correct);
    setForm((f) => ({ ...f, choices: r.choices, correct_key: r.correct_key }));
    setErrors(({ choices: _c, correct_key: _k, ...rest }) => rest);
  }

  const clientInvalid = feedback.status === "error" && feedback.error === null;

  return (
    <AdminPage
      title={current ? ADMIN_TERMS.questionEditor : ADMIN_TERMS.newQuestion}
      description={
        current ? (
          <span className="inline-flex flex-wrap items-center gap-2">
            <ContentStatusTag status={status} />
            <span className="tnum">Version {current.version}</span>
            <span>· Updated {longDate(current.updated_at)}</span>
            {dirty ? (
              <StatusTag tone="warning">Unsaved changes</StatusTag>
            ) : null}
          </span>
        ) : (
          "New questions are saved as Draft. Publishing needs a source or reference."
        )
      }
    >
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void onSaveDraft();
        }}
        className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]"
      >
        <div className="flex min-w-0 flex-col gap-5">
          <Section aria-labelledby="qe-content">
            <Tabs
              value={mode}
              onValueChange={(v) => switchMode(v as EditorMode)}
            >
              <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
                <SectionHeader
                  id="qe-content"
                  title="Question"
                  className="mb-0"
                />
                <TabsList
                  aria-label={EDITOR_TEXT_COPY.modesLabel}
                  className="sm:ml-auto"
                >
                  <TabsTrigger value="form" className="min-h-11">
                    {EDITOR_TEXT_COPY.modeForm}
                  </TabsTrigger>
                  <TabsTrigger value="text" className="min-h-11">
                    {EDITOR_TEXT_COPY.modeText}
                  </TabsTrigger>
                </TabsList>
              </div>
              <TabsContent value="text" className="mt-0">
                <QuestionTextMode
                  text={text}
                  onTextChange={onTextChange}
                  onBlur={() => void checkDuplicate()}
                  form={form}
                  catalog={catalog}
                  errors={errorList(errors)}
                  edited={draft !== null}
                />
              </TabsContent>
              <TabsContent value="form" className="mt-0">
                <div className="flex flex-col gap-4">
                  <Field
                    id="qe-stem"
                    label="Stem"
                    error={errors.stem}
                    hint="The question learners read. We check for duplicates when you leave this field."
                  >
                    {(p) => (
                      <TextArea
                        {...p}
                        rows={4}
                        value={form.stem}
                        maxLength={4000}
                        onChange={(e) => update("stem", e.target.value)}
                        onBlur={() => void checkDuplicate()}
                      />
                    )}
                  </Field>

                  <fieldset
                    className="flex flex-col gap-2"
                    aria-describedby={
                      cn(
                        "qe-choices-hint",
                        errors.choices && "qe-choices-error",
                        errors.correct_key && "qe-correct-error",
                      ) || undefined
                    }
                  >
                    <legend className="text-sm font-semibold">
                      Choices and correct answer
                    </legend>
                    <p id="qe-choices-hint" className="text-xs text-ink-2">
                      Fill the oval of the correct answer. {MIN_CHOICES} to{" "}
                      {MAX_CHOICES} choices, lettered in order.
                    </p>
                    <ul className="flex flex-col gap-2">
                      {form.choices.map((c, i) => {
                        const checked = form.correct_key === c.key;
                        const err = errors[`choices.${i}`];
                        return (
                          <li key={c.key} className="flex flex-col gap-1">
                            <div className="flex items-center gap-2">
                              <label
                                className={cn(
                                  "relative grid size-12 shrink-0 cursor-pointer place-items-center has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary hover:bg-surface-2",
                                )}
                              >
                                <input
                                  type="radio"
                                  name="qe-correct"
                                  value={c.key}
                                  checked={checked}
                                  onChange={() => update("correct_key", c.key)}
                                  className="sr-only"
                                />
                                <Oval
                                  size="lg"
                                  letter={c.key}
                                  filled={checked}
                                />
                                <span className="sr-only">
                                  Choice {c.key} is the correct answer
                                </span>
                              </label>
                              <TextInput
                                aria-label={`Choice ${c.key} text`}
                                aria-invalid={err ? true : undefined}
                                aria-describedby={
                                  err ? `qe-choice-${i}-error` : undefined
                                }
                                value={c.text}
                                maxLength={500}
                                onChange={(e) => {
                                  const next = form.choices.map((x, j) =>
                                    j === i
                                      ? { ...x, text: e.target.value }
                                      : x,
                                  );
                                  setForm((f) => ({ ...f, choices: next }));
                                  if (err)
                                    setErrors(
                                      ({ [`choices.${i}`]: _d, ...rest }) =>
                                        rest,
                                    );
                                }}
                              />
                              <Button
                                variant="ghost"
                                size="icon"
                                aria-label={`Remove choice ${c.key}`}
                                disabled={form.choices.length <= MIN_CHOICES}
                                onClick={() =>
                                  setChoices(
                                    form.choices.filter((_, j) => j !== i),
                                    form.correct_key,
                                  )
                                }
                              >
                                <Trash2 aria-hidden />
                              </Button>
                            </div>
                            {err ? (
                              <p
                                id={`qe-choice-${i}-error`}
                                className="pl-14 text-xs font-semibold text-danger"
                              >
                                {err}
                              </p>
                            ) : null}
                          </li>
                        );
                      })}
                    </ul>
                    <div className="flex flex-wrap items-center gap-3">
                      <Button
                        variant="secondary"
                        disabled={form.choices.length >= MAX_CHOICES}
                        onClick={() =>
                          setChoices(
                            [
                              ...form.choices,
                              {
                                key: CHOICE_KEYS[form.choices.length],
                                text: "",
                              },
                            ],
                            form.correct_key,
                          )
                        }
                      >
                        <Plus aria-hidden /> Add choice
                      </Button>
                      <span className="tnum text-xs text-ink-3">
                        {form.choices.length} of {MAX_CHOICES} choices
                      </span>
                    </div>
                    {errors.choices ? (
                      <p
                        id="qe-choices-error"
                        className="text-xs font-semibold text-danger"
                      >
                        {errors.choices}
                      </p>
                    ) : null}
                    {errors.correct_key ? (
                      <p
                        id="qe-correct-error"
                        className="text-xs font-semibold text-danger"
                      >
                        {errors.correct_key}
                      </p>
                    ) : null}
                  </fieldset>

                  <Field
                    id="qe-explanation"
                    label="Explanation"
                    optional
                    error={errors.explanation}
                    hint="Shown to learners after they answer, depending on the exam's feedback policy."
                  >
                    {(p) => (
                      <TextArea
                        {...p}
                        rows={3}
                        maxLength={4000}
                        value={form.explanation}
                        onChange={(e) => update("explanation", e.target.value)}
                      />
                    )}
                  </Field>
                  <Field
                    id="qe-hint"
                    label="Hint"
                    optional
                    error={errors.hint}
                    hint="Only shown in Practice when hints are on."
                  >
                    {(p) => (
                      <TextInput
                        {...p}
                        maxLength={1000}
                        value={form.hint}
                        onChange={(e) => update("hint", e.target.value)}
                      />
                    )}
                  </Field>
                </div>
              </TabsContent>
            </Tabs>
          </Section>

          {matches.length ? (
            <p className="flex flex-wrap items-center gap-2 rounded-control border border-warning bg-warning-soft px-3 py-2 text-sm text-warning">
              <AlertTriangle aria-hidden className="size-4" />
              <span className="flex-1">Possible duplicate found.</span>
              <Button variant="secondary" onClick={() => setDupOpen(true)}>
                View matches
              </Button>
            </p>
          ) : null}
          <DuplicateWarning
            open={dupOpen}
            onOpenChange={setDupOpen}
            stem={form.stem}
            matches={matches}
          />

          {mode === "form" ? (
            <Section aria-labelledby="qe-class">
              <SectionHeader id="qe-class" title="Classification" />
              <div className="grid gap-4 md:grid-cols-2">
                <Field
                  id="qe-subject"
                  label="Subject"
                  error={errors.subject_id}
                >
                  {(p) => (
                    <NativeSelect
                      {...p}
                      value={form.subject_id}
                      onChange={(e) => {
                        setForm((f) => ({
                          ...f,
                          subject_id: e.target.value,
                          topic_id: "",
                          competency_id: null,
                        }));
                        setErrors(({ subject_id: _s, ...rest }) => rest);
                      }}
                    >
                      <option value="">Choose a subject</option>
                      {subjects.data?.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </NativeSelect>
                  )}
                </Field>
                <Field
                  id="qe-topic"
                  label="Topic"
                  error={errors.topic_id}
                  hint={!form.subject_id ? "Choose a subject first" : undefined}
                >
                  {(p) => (
                    <NativeSelect
                      {...p}
                      value={form.topic_id}
                      disabled={!form.subject_id}
                      onChange={(e) => {
                        setForm((f) => ({
                          ...f,
                          topic_id: e.target.value,
                          competency_id: null,
                        }));
                        setErrors(({ topic_id: _t, ...rest }) => rest);
                      }}
                    >
                      <option value="">Choose a topic</option>
                      {topics.data?.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </NativeSelect>
                  )}
                </Field>
                <Field
                  id="qe-competency"
                  label="Competency"
                  optional
                  error={errors.competency_id}
                  hint={
                    form.topic_id && competencies.data?.length === 0
                      ? "This topic has no competencies yet."
                      : undefined
                  }
                >
                  {(p) => (
                    <NativeSelect
                      {...p}
                      value={form.competency_id ?? ""}
                      disabled={!form.topic_id || !competencies.data?.length}
                      onChange={(e) =>
                        update("competency_id", e.target.value || null)
                      }
                    >
                      <option value="">No competency</option>
                      {competencies.data?.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.code} · {c.description}
                        </option>
                      ))}
                    </NativeSelect>
                  )}
                </Field>
                <Field
                  id="qe-difficulty"
                  label="Difficulty"
                  error={errors.difficulty}
                >
                  {(p) => (
                    <NativeSelect
                      {...p}
                      value={form.difficulty}
                      onChange={(e) =>
                        update(
                          "difficulty",
                          e.target.value as QuestionForm["difficulty"],
                        )
                      }
                    >
                      {Object.entries(DIFFICULTY_LABEL).map(([v, l]) => (
                        <option key={v} value={v}>
                          {l}
                        </option>
                      ))}
                    </NativeSelect>
                  )}
                </Field>
                <Field
                  id="qe-source"
                  label="Source or reference"
                  error={errors.source}
                  hint="Required to publish. Cite the textbook, curriculum guide or author."
                  className="md:col-span-2"
                >
                  {(p) => (
                    <TextInput
                      {...p}
                      maxLength={1000}
                      value={form.source}
                      onChange={(e) => update("source", e.target.value)}
                    />
                  )}
                </Field>
                <Field
                  id="qe-tags"
                  label="Tags"
                  optional
                  error={errors.tags}
                  hint={`Up to ${MAX_TAGS} labels for search and filtering, each up to ${MAX_TAG_LENGTH} characters. Press Enter or type a comma to add.`}
                  className="md:col-span-2"
                >
                  {(p) => (
                    <TagInput
                      id={p.id}
                      describedBy={p["aria-describedby"]}
                      invalid={p["aria-invalid"]}
                      value={form.tags}
                      onChange={(t) => update("tags", t)}
                    />
                  )}
                </Field>
              </div>
            </Section>
          ) : null}
        </div>

        <div className="flex min-w-0 flex-col gap-5 xl:sticky xl:top-20">
          <Section aria-labelledby="qe-actions">
            <SectionHeader id="qe-actions" title="Actions" />
            <div className="flex flex-col gap-2">
              <Button
                type="submit"
                variant="secondary"
                loading={save.isPending && !setStatus.isPending}
                disabled={busy}
              >
                {!save.isPending ? <Save aria-hidden /> : null}
                Save draft
              </Button>
              <Button
                variant="primary"
                onClick={() => void onPublish()}
                loading={setStatus.isPending}
                disabled={busy}
              >
                {!setStatus.isPending ? <Send aria-hidden /> : null}
                {status === "published"
                  ? dirty
                    ? "Save and publish"
                    : "Published"
                  : "Publish"}
              </Button>
              {current && status !== "archived" ? (
                <Button
                  variant="destructive"
                  onClick={() => setArchiveOpen(true)}
                  disabled={busy}
                >
                  <Archive aria-hidden /> Archive
                </Button>
              ) : null}
              {feedback.status === "error" && feedback.message ? (
                <FormError message={feedback.message} />
              ) : clientInvalid ? (
                <FormError
                  message={
                    mode === "text"
                      ? EDITOR_TEXT_COPY.fixListed
                      : "Fix the highlighted fields, then try again."
                  }
                />
              ) : (
                <MutationFeedback
                  status={feedback.status}
                  error={feedback.error}
                  success={feedback.success}
                />
              )}
            </div>
          </Section>
          <VersionHistory
            versions={current?.versions ?? []}
            currentVersion={current?.version}
          />
        </div>
      </form>

      <ConfirmDialog
        open={archiveOpen}
        onOpenChange={setArchiveOpen}
        title="Archive this question?"
        description="Archived questions leave the bank for new exams. Past attempts keep the version they used. You can publish it again later."
        confirmLabel="Archive question"
        destructive
        pending={setStatus.isPending}
        error={setStatus.isError ? setStatus.error : undefined}
        onConfirm={() => void onArchive()}
      />
    </AdminPage>
  );
}

function focusFirstError(fields: Record<string, string>) {
  const order: [string, string][] = [
    ["stem", "qe-stem"],
    ["choices", "qe-choices-hint"],
    ["correct_key", "qe-choices-hint"],
    ["explanation", "qe-explanation"],
    ["hint", "qe-hint"],
    ["subject_id", "qe-subject"],
    ["topic_id", "qe-topic"],
    ["difficulty", "qe-difficulty"],
    ["source", "qe-source"],
    ["tags", "qe-tags"],
  ];
  const choiceIdx = Object.keys(fields).find((k) => k.startsWith("choices."));
  requestAnimationFrame(() => {
    if (fields.stem) return document.getElementById("qe-stem")?.focus();
    if (choiceIdx) {
      const n = Number(choiceIdx.split(".")[1]);
      return document
        .querySelectorAll<HTMLInputElement>(
          '[aria-label^="Choice "][aria-label$=" text"]',
        )
        [n]?.focus();
    }
    const hit = order.find(([f]) => fields[f]);
    if (!hit) return;
    const el = document.getElementById(hit[1]);
    if (hit[1] === "qe-choices-hint")
      document
        .querySelector<HTMLInputElement>('input[name="qe-correct"]')
        ?.focus();
    else el?.focus();
  });
}

/** Side-by-side duplicate warning popup: the stem being written next to each existing match. Advisory; never blocks saving. */
function DuplicateWarning({
  open,
  onOpenChange,
  stem,
  matches,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  stem: string;
  matches: DuplicateMatch[];
}) {
  return (
    <Dialog open={open && matches.length > 0} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85dvh] max-w-3xl overflow-y-auto">
        <DialogTitle className="flex items-center gap-2 text-lg">
          <AlertTriangle aria-hidden className="size-5 text-warning" />
          Possible duplicate
        </DialogTitle>
        <DialogDescription>
          {matches.length === 1
            ? "One existing question looks"
            : `${matches.length} existing questions look`}{" "}
          like this one. You can still save; check before publishing.
        </DialogDescription>
        <ul className="flex flex-col gap-3">
          {matches.map((m) => (
            <li key={m.question_id} className="grid gap-3 md:grid-cols-2">
              <div className="border border-line bg-surface-2 p-3">
                <p className="mb-1 text-xs font-semibold text-ink-3">
                  Your stem
                </p>
                <p className="text-sm whitespace-pre-wrap">{stem}</p>
              </div>
              <div className="border border-warning p-3">
                <p className="mb-1 flex flex-wrap items-center gap-2 text-xs font-semibold text-ink-3">
                  Existing question
                  <StatusTag tone="warning">
                    {m.match === "exact" ? "Exact match" : "Similar opening"}
                  </StatusTag>
                  <ContentStatusTag status={m.status} />
                </p>
                <p className="text-sm whitespace-pre-wrap">{m.stem}</p>
                <Link
                  href={`/admin/questions/${m.question_id}`}
                  target="_blank"
                  className="link mt-2 inline-flex min-h-11 items-center text-sm"
                >
                  Open existing question in a new tab
                </Link>
              </div>
            </li>
          ))}
        </ul>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="primary">Keep editing</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Read-only version history, newest first. Each version expands to show its choices. */
function VersionHistory({
  versions,
  currentVersion,
}: {
  versions: AdminQuestionDetail["versions"];
  currentVersion?: number;
}) {
  const sorted = [...versions].sort((a, b) => b.version - a.version);
  return (
    <Section aria-labelledby="qe-versions">
      <SectionHeader
        id="qe-versions"
        title="Version history"
        meta={sorted.length ? `${sorted.length}` : undefined}
      />
      {sorted.length === 0 ? (
        <EmptyState>Version 1 is created when you first save.</EmptyState>
      ) : (
        <ol className="divide-y divide-line">
          {sorted.map((v) => (
            <li key={v.id} className="py-1">
              <details className="group">
                <summary className="flex min-h-11 cursor-pointer list-none flex-col justify-center gap-0.5 py-1.5 [&::-webkit-details-marker]:hidden">
                  <span className="flex items-center gap-2 text-sm font-semibold">
                    Version {v.version}
                    {v.version === currentVersion ? (
                      <StatusTag tone="primary">Current</StatusTag>
                    ) : null}
                    <span className="ml-auto text-xs font-normal text-ink-3">
                      {shortDate(v.created_at)}
                    </span>
                  </span>
                  <span className="line-clamp-2 text-xs text-ink-2">
                    {v.stem}
                  </span>
                </summary>
                <div className="flex flex-col gap-2 pt-1 pb-2 text-sm">
                  <ul className="flex flex-col gap-1">
                    {v.choices.map((c) => (
                      <li key={c.key} className="flex items-start gap-2">
                        <Oval
                          size="sm"
                          letter={c.key}
                          filled={c.key === v.correct_key}
                        />
                        <span>
                          {c.text}
                          {c.key === v.correct_key ? (
                            <span className="sr-only"> (correct answer)</span>
                          ) : null}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <p className="text-xs text-ink-2">
                    Correct answer {v.correct_key} · Source:{" "}
                    {v.source || "none"}
                  </p>
                  <p className="text-xs text-ink-3">
                    Saved {longDate(v.created_at)}
                  </p>
                </div>
              </details>
            </li>
          ))}
        </ol>
      )}
    </Section>
  );
}
