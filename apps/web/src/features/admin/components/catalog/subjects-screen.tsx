"use client";

import * as React from "react";
import Link from "next/link";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { z } from "zod";
import type { AdminSubject, ContentStatus, SubjectBody, SubjectKind } from "@sulong/contracts";
import { useAdminMutation, useSubjects } from "@/features/admin/api/admin";
import { AdminPage, ConfirmDialog, ContentStatusTag, MutationFeedback, PhoneMeta, RowMenu, TableFrame, fieldErrors, thead, wideCell } from "@/features/admin/components/common";
import { zodFields } from "@/features/admin/components/motivation/shared";
import { confirmLeave, useUnsavedChanges } from "@/features/admin/hooks/use-unsaved-changes";
import { qk } from "@/shared/lib/query";
import { num } from "@/shared/lib/format";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/shared/ui/dialog";
import { Checkbox, Field, NativeSelect, TextInput } from "@/shared/ui/field";
import { SkeletonRows } from "@/shared/ui/skeleton";
import { EmptyState, ErrorState } from "@/shared/ui/states";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";
import { ADMIN_FEEDBACK, ADMIN_TERMS, CONTENT_STATUS_LABEL, SUBJECT_KIND_LABEL } from "@/shared/content";

/** Mirrors apps/api/src/catalog/admin.rs check_subject. */
export const subjectSchema = z.object({
  code: z.string().regex(/^[A-Z0-9_]{2,32}$/, "Use 2 to 32 upper-case letters, digits or underscores."),
  name: z.string().trim().min(1, "Enter a name of 1 to 120 characters.").max(120, "Enter a name of 1 to 120 characters."),
  kind: z.enum(["gen_ed", "prof_ed", "specialization"]),
  applies_elementary: z.boolean(),
  applies_secondary: z.boolean(),
  status: z.enum(["draft", "published", "archived"]),
  sort_order: z.number().int("Use a whole number."),
});

type Form = { code: string; name: string; kind: SubjectKind; applies_elementary: boolean; applies_secondary: boolean; status: ContentStatus; sort_order: string };

function toForm(s?: AdminSubject): Form {
  return {
    code: s?.code ?? "",
    name: s?.name ?? "",
    kind: s?.kind ?? "specialization",
    applies_elementary: s?.applies_elementary ?? true,
    applies_secondary: s?.applies_secondary ?? true,
    status: s?.status ?? "published",
    sort_order: String(s?.sort_order ?? 0),
  };
}

function SubjectForm({ subject, onDone }: { subject?: AdminSubject; onDone: () => void }) {
  const initial = React.useMemo(() => toForm(subject), [subject]);
  const [f, setF] = React.useState<Form>(initial);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const dirty = JSON.stringify(f) !== JSON.stringify(initial);
  useUnsavedChanges(dirty);
  const save = useAdminMutation<SubjectBody, AdminSubject>(
    subject ? "put" : "post",
    subject ? `/admin/subjects/${subject.id}` : "/admin/subjects",
    [qk.admin.subjects, ["admin", "audit-logs"]],
    { onSuccess: () => setTimeout(onDone, 0) },
  );
  const errs = { ...fieldErrors(save.error), ...errors };
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((p) => ({ ...p, [k]: v }));

  return (
    <form
      noValidate
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        const parsed = subjectSchema.safeParse({ ...f, code: f.code.trim().toUpperCase(), sort_order: Number(f.sort_order) });
        if (!parsed.success) return setErrors(zodFields(parsed.error));
        setErrors({});
        save.mutate(parsed.data);
      }}
    >
      <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
        <Field id="sf-code" label="Code" hint="e.g. GENED" error={errs.code}>
          {(p) => <TextInput {...p} value={f.code} onChange={(e) => set("code", e.target.value.toUpperCase())} autoCapitalize="characters" />}
        </Field>
        <Field id="sf-name" label="Name" error={errs.name}>
          {(p) => <TextInput {...p} value={f.name} onChange={(e) => set("name", e.target.value)} />}
        </Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field id="sf-kind" label="Kind" error={errs.kind}>
          {(p) => (
            <NativeSelect {...p} value={f.kind} onChange={(e) => set("kind", e.target.value as SubjectKind)}>
              {(Object.keys(SUBJECT_KIND_LABEL) as SubjectKind[]).map((k) => (
                <option key={k} value={k}>
                  {SUBJECT_KIND_LABEL[k]}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
        <Field id="sf-status" label="Status" error={errs.status}>
          {(p) => (
            <NativeSelect {...p} value={f.status} onChange={(e) => set("status", e.target.value as ContentStatus)}>
              {(Object.keys(CONTENT_STATUS_LABEL) as ContentStatus[]).map((s) => (
                <option key={s} value={s}>
                  {CONTENT_STATUS_LABEL[s]}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
        <Field id="sf-sort" label="Sort order" error={errs.sort_order}>
          {(p) => <TextInput {...p} inputMode="numeric" value={f.sort_order} onChange={(e) => set("sort_order", e.target.value)} />}
        </Field>
      </div>
      <fieldset className="flex flex-col">
        <legend className="mb-1 text-sm font-semibold">Applies to</legend>
        <div className="flex flex-wrap gap-x-6">
          <Checkbox label="Elementary" checked={f.applies_elementary} onChange={(e) => set("applies_elementary", e.target.checked)} />
          <Checkbox label="Secondary" checked={f.applies_secondary} onChange={(e) => set("applies_secondary", e.target.checked)} />
        </div>
      </fieldset>
      <MutationFeedback status={save.status} error={save.error} success={ADMIN_FEEDBACK.saved} />
      <DialogFooter>
        <DialogClose asChild>
          <Button variant="secondary">Cancel</Button>
        </DialogClose>
        <Button type="submit" variant="primary" loading={save.isPending}>
          {subject ? "Save subject" : "Create subject"}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** C04 Subject Management. Each subject opens C05 for its topics and competencies. */
export function SubjectsScreen() {
  const q = useSubjects();
  const [editing, setEditing] = React.useState<AdminSubject | "new" | null>(null);
  const [deleting, setDeleting] = React.useState<AdminSubject | null>(null);
  const del = useAdminMutation<string>("del", (id) => `/admin/subjects/${id}`, [qk.admin.subjects, ["admin", "audit-logs"]], {
    onSuccess: () => setDeleting(null),
  });
  const subjects = [...(q.data ?? [])].sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));

  return (
    <AdminPage
      title={ADMIN_TERMS.subjects}
      description="Board exam parts and specializations. Open a subject to manage its topics and competencies."
      actions={
        <Button variant="primary" onClick={() => setEditing("new")}>
          <Plus aria-hidden /> New subject
        </Button>
      }
    >
      <MutationFeedback status={del.status === "success" ? "success" : "idle"} success={ADMIN_FEEDBACK.deleted} />
      <TableFrame>
        {q.isPending ? (
          <div className="p-4">
            <SkeletonRows rows={6} />
          </div>
        ) : q.isError ? (
          <div className="p-4">
            <ErrorState message={ADMIN_FEEDBACK.loadFailed("subjects")} error={q.error} onRetry={() => q.refetch()} retrying={q.isRefetching} />
          </div>
        ) : subjects.length === 0 ? (
          <div className="p-4">
            <EmptyState>No subjects yet. Create General Education, Professional Education and the specializations first.</EmptyState>
          </div>
        ) : (
          <Table>
            <TableCaption>Subjects, in sort order</TableCaption>
            <TableHeader className={thead}>
              <TableRow>
                <TableHead scope="col">Subject</TableHead>
                <TableHead scope="col" className={wideCell}>Code</TableHead>
                <TableHead scope="col" className={wideCell}>Kind</TableHead>
                <TableHead scope="col" className="hidden lg:table-cell">Applies to</TableHead>
                <TableHead scope="col">Status</TableHead>
                <TableHead scope="col" className={`text-right ${wideCell}`}>Topics</TableHead>
                <TableHead scope="col" className={`text-right ${wideCell}`}>Questions</TableHead>
                <TableHead scope="col">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {subjects.map((s) => (
                <TableRow key={s.id}>
                  <TableHead scope="row" className="font-semibold text-ink">
                    <Link href={`/admin/subjects/${s.id}`} className="link">
                      {s.name}
                    </Link>
                    <PhoneMeta>
                      {SUBJECT_KIND_LABEL[s.kind] ?? s.kind} · {num(s.topic_count)} topics · {num(s.question_count)} questions
                    </PhoneMeta>
                  </TableHead>
                  <TableCell className={`font-mono text-xs ${wideCell}`}>{s.code}</TableCell>
                  <TableCell className={wideCell}>{SUBJECT_KIND_LABEL[s.kind] ?? s.kind}</TableCell>
                  <TableCell className="hidden lg:table-cell">{[s.applies_elementary && "Elementary", s.applies_secondary && "Secondary"].filter(Boolean).join(", ") || "–"}</TableCell>
                  <TableCell>
                    <ContentStatusTag status={s.status} />
                  </TableCell>
                  <TableCell className={`text-right ${wideCell}`}>{num(s.topic_count)}</TableCell>
                  <TableCell className={`text-right ${wideCell}`}>{num(s.question_count)}</TableCell>
                  <TableCell className="py-1.5">
                    <RowMenu
                      name={s.name}
                      actions={[
                        { label: "Edit subject", icon: Pencil, onSelect: () => setEditing(s) },
                        { label: "Delete subject", icon: Trash2, tone: "danger", separated: true, onSelect: () => (del.reset(), setDeleting(s)) },
                      ]}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </TableFrame>

      <Dialog open={editing !== null} onOpenChange={(o) => { if (!o && confirmLeave()) setEditing(null); }}>
        <DialogContent className="max-h-[90dvh] max-w-xl overflow-y-auto">
          <DialogTitle>{editing === "new" ? "New subject" : "Edit subject"}</DialogTitle>
          <DialogDescription>Changes are written to the audit log.</DialogDescription>
          {editing !== null ? <SubjectForm subject={editing === "new" ? undefined : editing} onDone={() => setEditing(null)} /> : null}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.name ?? "subject"}?`}
        description="This cannot be undone. A subject that still has topics or questions cannot be deleted; archive it instead."
        confirmLabel="Delete subject"
        destructive
        pending={del.isPending}
        error={del.isError ? del.error : undefined}
        onConfirm={() => deleting && del.mutate(deleting.id)}
      />
    </AdminPage>
  );
}
