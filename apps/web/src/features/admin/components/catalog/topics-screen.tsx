"use client";

import * as React from "react";
import { ChevronDown, ChevronRight, Pencil, Plus, Trash2 } from "lucide-react";
import { z } from "zod";
import type { AdminCompetency, AdminSubject, AdminTopic, CompetencyBody, ContentStatus, TopicBody } from "@sulong/contracts";
import { useAdminMutation, useCompetencies, useSubjects, useTopics } from "@/features/admin/api/admin";
import { AdminPage, ConfirmDialog, ContentStatusTag, MutationFeedback, PhoneMeta, RowMenu, TableFrame, fieldErrors, thead, wideCell } from "@/features/admin/components/common";
import { zodFields } from "@/features/admin/components/motivation/shared";
import { confirmLeave, useUnsavedChanges } from "@/features/admin/hooks/use-unsaved-changes";
import { qk } from "@/shared/lib/query";
import { num } from "@/shared/lib/format";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/shared/ui/dialog";
import { Field, NativeSelect, TextInput } from "@/shared/ui/field";
import { SkeletonRows } from "@/shared/ui/skeleton";
import { EmptyState, ErrorState } from "@/shared/ui/states";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";
import { ADMIN_FEEDBACK, ADMIN_TERMS, CONTENT_STATUS_LABEL, SUBJECT_KIND_LABEL } from "@/shared/content";

/** Mirrors apps/api/src/catalog/admin.rs check_topic / check_competency. */
const topicSchema = z.object({
  code: z.string().regex(/^[a-z0-9-]{2,64}$/, "Use 2 to 64 lower-case letters, digits or hyphens."),
  name: z.string().trim().min(1, "Enter a name of 1 to 120 characters.").max(120, "Enter a name of 1 to 120 characters."),
  status: z.enum(["draft", "published", "archived"]),
  sort_order: z.number().int("Use a whole number."),
});
const competencySchema = z.object({
  code: z.string().trim().min(1, "Enter a code of 1 to 64 characters.").max(64, "Enter a code of 1 to 64 characters."),
  description: z.string().trim().min(1, "Enter 1 to 500 characters.").max(500, "Enter 1 to 500 characters."),
  status: z.enum(["draft", "published", "archived"]),
});

function StatusSelect({ id, value, onChange, error }: { id: string; value: ContentStatus; onChange: (v: ContentStatus) => void; error?: string }) {
  return (
    <Field id={id} label="Status" error={error}>
      {(p) => (
        <NativeSelect {...p} value={value} onChange={(e) => onChange(e.target.value as ContentStatus)}>
          {(Object.keys(CONTENT_STATUS_LABEL) as ContentStatus[]).map((s) => (
            <option key={s} value={s}>
              {CONTENT_STATUS_LABEL[s]}
            </option>
          ))}
        </NativeSelect>
      )}
    </Field>
  );
}

function TopicForm({ subjectId, topic, onDone }: { subjectId: string; topic?: AdminTopic; onDone: () => void }) {
  const initial = React.useMemo(
    () => ({ code: topic?.code ?? "", name: topic?.name ?? "", status: (topic?.status ?? "published") as ContentStatus, sort_order: String(topic?.sort_order ?? 0) }),
    [topic],
  );
  const [f, setF] = React.useState(initial);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  useUnsavedChanges(JSON.stringify(f) !== JSON.stringify(initial));
  const save = useAdminMutation<TopicBody, AdminTopic>(
    topic ? "put" : "post",
    topic ? `/admin/topics/${topic.id}` : "/admin/topics",
    [qk.admin.topics(subjectId), qk.admin.subjects, ["admin", "audit-logs"]],
    { onSuccess: () => setTimeout(onDone, 0) },
  );
  const errs = { ...fieldErrors(save.error), ...errors };
  return (
    <form
      noValidate
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        const parsed = topicSchema.safeParse({ ...f, code: f.code.trim().toLowerCase(), sort_order: Number(f.sort_order) });
        if (!parsed.success) return setErrors(zodFields(parsed.error));
        setErrors({});
        save.mutate({ ...parsed.data, subject_id: subjectId });
      }}
    >
      <Field id="tf-name" label="Name" error={errs.name}>
        {(p) => <TextInput {...p} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />}
      </Field>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field id="tf-code" label="Code" hint="e.g. gened-math" error={errs.code}>
          {(p) => <TextInput {...p} value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.toLowerCase() })} />}
        </Field>
        <StatusSelect id="tf-status" value={f.status} onChange={(status) => setF({ ...f, status })} error={errs.status} />
        <Field id="tf-sort" label="Sort order" error={errs.sort_order}>
          {(p) => <TextInput {...p} inputMode="numeric" value={f.sort_order} onChange={(e) => setF({ ...f, sort_order: e.target.value })} />}
        </Field>
      </div>
      <MutationFeedback status={save.status} error={save.error} success={ADMIN_FEEDBACK.saved} />
      <DialogFooter>
        <DialogClose asChild>
          <Button variant="secondary">Cancel</Button>
        </DialogClose>
        <Button type="submit" variant="primary" loading={save.isPending}>
          {topic ? "Save topic" : "Create topic"}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** Inline add/edit row for a competency (nested under its topic). */
function CompetencyForm({ topicId, competency, onDone }: { topicId: string; competency?: AdminCompetency; onDone: () => void }) {
  const initial = React.useMemo(
    () => ({ code: competency?.code ?? "", description: competency?.description ?? "", status: (competency?.status ?? "published") as ContentStatus }),
    [competency],
  );
  const [f, setF] = React.useState(initial);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  useUnsavedChanges(JSON.stringify(f) !== JSON.stringify(initial));
  const save = useAdminMutation<CompetencyBody, AdminCompetency>(
    competency ? "put" : "post",
    competency ? `/admin/topics/${topicId}/competencies/${competency.id}` : `/admin/topics/${topicId}/competencies`,
    [qk.admin.competencies(topicId), ["admin", "audit-logs"]],
    {
      onSuccess: () => {
        if (!competency) setF({ code: "", description: "", status: "published" });
        else setTimeout(onDone, 0);
      },
    },
  );
  const errs = { ...fieldErrors(save.error), ...errors };
  const idp = `cf-${competency?.id ?? `new-${topicId}`}`;
  return (
    <form
      noValidate
      aria-label={competency ? `Edit competency ${competency.code}` : "Add a competency"}
      className="flex flex-col gap-2 border border-line bg-surface p-3"
      onSubmit={(e) => {
        e.preventDefault();
        const parsed = competencySchema.safeParse(f);
        if (!parsed.success) return setErrors(zodFields(parsed.error));
        setErrors({});
        save.mutate(parsed.data);
      }}
    >
      <div className="grid gap-2 md:grid-cols-[9rem_1fr_9rem]">
        <Field id={`${idp}-code`} label="Code" error={errs.code}>
          {(p) => <TextInput {...p} value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} />}
        </Field>
        <Field id={`${idp}-desc`} label="Description" error={errs.description}>
          {(p) => <TextInput {...p} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />}
        </Field>
        <StatusSelect id={`${idp}-status`} value={f.status} onChange={(status) => setF({ ...f, status })} error={errs.status} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" variant={competency ? "primary" : "secondary"} loading={save.isPending}>
          {competency ? "Save competency" : (
            <>
              <Plus aria-hidden /> Add competency
            </>
          )}
        </Button>
        {competency ? (
          <Button variant="ghost" onClick={() => confirmLeave() && onDone()}>
            Cancel
          </Button>
        ) : null}
        <MutationFeedback status={save.status} error={save.error} success={competency ? ADMIN_FEEDBACK.saved : "Competency added."} />
      </div>
    </form>
  );
}

function Competencies({ topic }: { topic: AdminTopic }) {
  const q = useCompetencies(topic.id);
  const [editing, setEditing] = React.useState<string | null>(null);
  const [deleting, setDeleting] = React.useState<AdminCompetency | null>(null);
  const del = useAdminMutation<string>("del", (id) => `/admin/topics/${topic.id}/competencies/${id}`, [qk.admin.competencies(topic.id), ["admin", "audit-logs"]], {
    onSuccess: () => setDeleting(null),
  });
  return (
    <div className="flex flex-col gap-3 bg-surface-2 p-3 md:p-4">
      <h3 className="text-sm font-bold">{ADMIN_TERMS.competencies} in {topic.name}</h3>
      {q.isPending ? (
        <SkeletonRows rows={2} />
      ) : q.isError ? (
        <ErrorState message={ADMIN_FEEDBACK.loadFailed("competencies")} error={q.error} onRetry={() => q.refetch()} />
      ) : q.data.length === 0 ? (
        <EmptyState>No competencies yet. Add the learning competencies this topic covers.</EmptyState>
      ) : (
        <ul className="flex flex-col gap-2">
          {q.data.map((c) =>
            editing === c.id ? (
              <li key={c.id}>
                <CompetencyForm topicId={topic.id} competency={c} onDone={() => setEditing(null)} />
              </li>
            ) : (
              <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 border border-line bg-surface px-3 py-1.5">
                <span className="font-mono text-xs">{c.code}</span>
                <span className="min-w-0 flex-1 text-sm">{c.description}</span>
                <ContentStatusTag status={c.status} />
                <RowMenu
                  name={`competency ${c.code}`}
                  actions={[
                    { label: "Edit competency", icon: Pencil, onSelect: () => setEditing(c.id) },
                    { label: "Delete competency", icon: Trash2, tone: "danger", separated: true, onSelect: () => (del.reset(), setDeleting(c)) },
                  ]}
                />
              </li>
            ),
          )}
        </ul>
      )}
      <CompetencyForm topicId={topic.id} onDone={() => undefined} />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete competency ${deleting?.code ?? ""}?`}
        description="This cannot be undone. A competency used by questions cannot be deleted; archive it instead."
        confirmLabel="Delete competency"
        destructive
        pending={del.isPending}
        error={del.isError ? del.error : undefined}
        onConfirm={() => deleting && del.mutate(deleting.id)}
      />
    </div>
  );
}

/** C05 Topic Management for one subject, with competencies nested under each topic. */
export function TopicsScreen({ subjectId }: { subjectId: string }) {
  const subjects = useSubjects();
  const subject: AdminSubject | undefined = subjects.data?.find((s) => s.id === subjectId);
  const q = useTopics(subjectId);
  const [open, setOpen] = React.useState<Set<string>>(new Set());
  const [editing, setEditing] = React.useState<AdminTopic | "new" | null>(null);
  const [deleting, setDeleting] = React.useState<AdminTopic | null>(null);
  const del = useAdminMutation<string>("del", (id) => `/admin/topics/${id}`, [qk.admin.topics(subjectId), qk.admin.subjects, ["admin", "audit-logs"]], {
    onSuccess: () => setDeleting(null),
  });
  const topics = [...(q.data ?? [])].sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));
  const toggle = (id: string) =>
    setOpen((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  return (
    <AdminPage
      title={subject ? `${ADMIN_TERMS.topics}: ${subject.name}` : ADMIN_TERMS.topics}
      description={subject ? `${SUBJECT_KIND_LABEL[subject.kind]} · code ${subject.code}. Expand a topic to manage its competencies.` : "Expand a topic to manage its competencies."}
      actions={
        <Button variant="primary" onClick={() => setEditing("new")}>
          <Plus aria-hidden /> New topic
        </Button>
      }
    >
      <MutationFeedback status={del.status === "success" ? "success" : "idle"} success={ADMIN_FEEDBACK.deleted} />
      <TableFrame>
        {q.isPending ? (
          <div className="p-4">
            <SkeletonRows rows={5} />
          </div>
        ) : q.isError ? (
          <div className="p-4">
            <ErrorState message={ADMIN_FEEDBACK.loadFailed("topics")} error={q.error} onRetry={() => q.refetch()} retrying={q.isRefetching} />
          </div>
        ) : topics.length === 0 ? (
          <div className="p-4">
            <EmptyState>No topics in this subject yet. Questions need a topic, so add one first.</EmptyState>
          </div>
        ) : (
          <Table>
            <TableCaption>Topics in {subject?.name ?? "this subject"}</TableCaption>
            <TableHeader className={thead}>
              <TableRow>
                <TableHead scope="col">Topic</TableHead>
                <TableHead scope="col" className={wideCell}>Code</TableHead>
                <TableHead scope="col">Status</TableHead>
                <TableHead scope="col" className={`text-right ${wideCell}`}>Questions</TableHead>
                <TableHead scope="col">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {topics.map((t) => {
                const isOpen = open.has(t.id);
                return (
                  <React.Fragment key={t.id}>
                    <TableRow className={cn(isOpen && "bg-surface-2")}>
                      <TableHead scope="row" className="py-1.5 font-semibold text-ink">
                        <button
                          type="button"
                          aria-expanded={isOpen}
                          aria-controls={`comp-${t.id}`}
                          onClick={() => toggle(t.id)}
                          className="inline-flex min-h-11 items-center gap-1.5 text-left hover:underline"
                        >
                          {isOpen ? <ChevronDown aria-hidden className="size-4" /> : <ChevronRight aria-hidden className="size-4" />}
                          {t.name}
                          <span className="sr-only">, {isOpen ? "hide" : "show"} competencies</span>
                        </button>
                        <PhoneMeta className="pl-5.5">{num(t.question_count)} questions</PhoneMeta>
                      </TableHead>
                      <TableCell className={`font-mono text-xs ${wideCell}`}>{t.code}</TableCell>
                      <TableCell>
                        <ContentStatusTag status={t.status} />
                      </TableCell>
                      <TableCell className={`text-right ${wideCell}`}>{num(t.question_count)}</TableCell>
                      <TableCell className="py-1.5">
                        <RowMenu
                          name={t.name}
                          actions={[
                            { label: "Edit topic", icon: Pencil, onSelect: () => setEditing(t) },
                            { label: "Delete topic", icon: Trash2, tone: "danger", separated: true, onSelect: () => (del.reset(), setDeleting(t)) },
                          ]}
                        />
                      </TableCell>
                    </TableRow>
                    {isOpen ? (
                      <tr id={`comp-${t.id}`}>
                        <td colSpan={5} className="border-t border-line p-0">
                          <Competencies topic={t} />
                        </td>
                      </tr>
                    ) : null}
                  </React.Fragment>
                );
              })}
            </TableBody>
          </Table>
        )}
      </TableFrame>

      <Dialog open={editing !== null} onOpenChange={(o) => { if (!o && confirmLeave()) setEditing(null); }}>
        <DialogContent className="max-h-[90dvh] max-w-xl overflow-y-auto">
          <DialogTitle>{editing === "new" ? "New topic" : "Edit topic"}</DialogTitle>
          <DialogDescription>Changes are written to the audit log.</DialogDescription>
          {editing !== null ? <TopicForm subjectId={subjectId} topic={editing === "new" ? undefined : editing} onDone={() => setEditing(null)} /> : null}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.name ?? "topic"}?`}
        description="This cannot be undone. A topic that still has questions cannot be deleted; archive it instead."
        confirmLabel="Delete topic"
        destructive
        pending={del.isPending}
        error={del.isError ? del.error : undefined}
        onConfirm={() => deleting && del.mutate(deleting.id)}
      />
    </AdminPage>
  );
}
