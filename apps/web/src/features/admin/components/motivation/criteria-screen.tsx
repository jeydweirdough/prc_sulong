"use client";

import * as React from "react";
import { Pencil, Plus, Power, Trash2 } from "lucide-react";
import { z } from "zod";
import type { Criteria, CriteriaBody, CriteriaItem, CriteriaType, ExamMode } from "@sulong/contracts";
import { useAdminMutation, useAdminQuery } from "@/features/admin/api/admin";
import {
  AdminPage,
  ConfirmDialog,
  MutationFeedback,
  TableFrame,
  errorText,
  fieldErrors,
  thead,
  PhoneMeta,
  RowMenu,
  wideCell,
} from "@/features/admin/components/common";
import { confirmLeave, useUnsavedChanges } from "@/features/admin/hooks/use-unsaved-changes";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle, DialogClose } from "@/shared/ui/dialog";
import { Checkbox, Field, FormError, NativeSelect, TextArea, TextInput } from "@/shared/ui/field";
import { SkeletonRows } from "@/shared/ui/skeleton";
import { EmptyState, ErrorState } from "@/shared/ui/states";
import { StatusTag } from "@/shared/ui/status-tag";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";
import { ADMIN_FEEDBACK, ADMIN_TERMS, CRITERIA_LABEL, MODE_LABEL } from "@/shared/content";
import { num } from "@/shared/lib/format";
import { qk } from "@/shared/lib/query";
import { RewardsTabs, zodFields } from "./shared";

type Kind = "achievements" | "rewards";

const COPY: Record<Kind, { title: string; singular: string; description: string }> = {
  achievements: {
    title: ADMIN_TERMS.achievements,
    singular: "achievement",
    description: "Milestones learners unlock automatically when they meet the criteria. Checked when an exam finishes.",
  },
  rewards: {
    title: ADMIN_TERMS.rewards,
    singular: "reward",
    description: "Badges, themes and frames learners earn by reaching a criterion. No purchases and no chance-based rewards.",
  },
};

const CRITERIA_TYPES = Object.keys(CRITERIA_LABEL) as CriteriaType[];
const MODES = Object.keys(MODE_LABEL) as ExamMode[];

const schema = z.object({
  code: z.string().regex(/^[a-z0-9_]{2,64}$/, "Use 2 to 64 lower-case letters, digits or underscores."),
  name: z.string().trim().min(1, "Enter a name.").max(120, "Keep the name to 120 characters."),
  description: z.string().max(1000, "Keep the description to 1000 characters."),
  requirement: z.string().max(200, "Keep the requirement to 200 characters."),
  type: z.enum(CRITERIA_TYPES as [CriteriaType, ...CriteriaType[]]),
  threshold: z.number({ error: "Enter a whole number." }).int("Enter a whole number.").min(0, "Use 0 or more."),
  mode: z.union([z.enum(MODES as [ExamMode, ...ExamMode[]]), z.literal("")]),
  active: z.boolean(),
  sort_order: z.number({ error: "Enter a whole number." }).int("Enter a whole number."),
});

type FormState = {
  code: string;
  name: string;
  description: string;
  requirement: string;
  type: CriteriaType;
  threshold: string;
  mode: ExamMode | "";
  active: boolean;
  sort_order: string;
};

function toForm(item: CriteriaItem | null, nextSort: number): FormState {
  return {
    code: item?.code ?? "",
    name: item?.name ?? "",
    description: item?.description ?? "",
    requirement: item?.requirement ?? "",
    type: item?.criteria.type ?? "answers_total",
    threshold: String(item?.criteria.threshold ?? 1),
    mode: item?.criteria.mode ?? "",
    active: item?.active ?? true,
    sort_order: String(item?.sort_order ?? nextSort),
  };
}

/** Which criteria accept an exam mode filter. */
const MODE_TYPES: CriteriaType[] = ["attempts_completed", "score_at_least", "mock_passed"];

export function criteriaSummary(c: Criteria): string {
  const base = `${CRITERIA_LABEL[c.type] ?? c.type}: ${num(c.threshold)}`;
  return c.mode ? `${base} (${MODE_LABEL[c.mode] ?? c.mode})` : base;
}

function CriteriaForm({
  kind,
  item,
  nextSort,
  onDone,
}: {
  kind: Kind;
  item: CriteriaItem | null;
  nextSort: number;
  onDone: () => void;
}) {
  const initial = React.useMemo(() => toForm(item, nextSort), [item, nextSort]);
  const [f, setF] = React.useState<FormState>(initial);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const dirty = JSON.stringify(f) !== JSON.stringify(initial);
  useUnsavedChanges(dirty);
  const key = kind === "achievements" ? qk.admin.achievements : qk.admin.rewards;
  const save = useAdminMutation<CriteriaBody, CriteriaItem>(
    item ? "put" : "post",
    item ? `/admin/${kind}/${item.id}` : `/admin/${kind}`,
    [key],
    { onSuccess: () => onDone() },
  );
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setF((s) => ({ ...s, [k]: v }));
  const serverErrors = fieldErrors(save.error);
  const err = (k: string) => errors[k] ?? serverErrors[k] ?? null;
  const p = `crit-${item?.id ?? "new"}`;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = schema.safeParse({
      ...f,
      threshold: f.threshold.trim() === "" ? NaN : Number(f.threshold),
      sort_order: f.sort_order.trim() === "" ? NaN : Number(f.sort_order),
    });
    if (!parsed.success) {
      setErrors(zodFields(parsed.error));
      return;
    }
    setErrors({});
    const v = parsed.data;
    const criteria: Criteria = { type: v.type, threshold: v.threshold, ...(v.mode && MODE_TYPES.includes(v.type) ? { mode: v.mode } : {}) };
    save.mutate({
      code: v.code,
      name: v.name.trim(),
      description: v.description,
      requirement: v.requirement,
      criteria,
      active: v.active,
      sort_order: v.sort_order,
    });
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id={`${p}-name`} label="Name" error={err("name")}>
          {(a) => <TextInput {...a} value={f.name} onChange={(e) => set("name", e.target.value)} />}
        </Field>
        <Field id={`${p}-code`} label="Code" hint="Lower-case letters, digits and underscores." error={err("code")}>
          {(a) => <TextInput {...a} value={f.code} onChange={(e) => set("code", e.target.value)} autoCapitalize="none" spellCheck={false} />}
        </Field>
      </div>
      <Field id={`${p}-desc`} label="Description" hint="Shown to learners once earned." error={err("description")} optional>
        {(a) => <TextArea {...a} rows={2} value={f.description} onChange={(e) => set("description", e.target.value)} />}
      </Field>
      <Field id={`${p}-req`} label="Requirement" hint={'Shown before it is earned, for example "Answer 100 questions".'} error={err("requirement")} optional>
        {(a) => <TextInput {...a} value={f.requirement} onChange={(e) => set("requirement", e.target.value)} />}
      </Field>
      <fieldset className="grid gap-4 border border-line p-3 sm:grid-cols-3">
        <legend className="px-1 text-sm font-semibold">Criteria</legend>
        <Field id={`${p}-type`} label="Type" error={err("type") ?? err("criteria")}>
          {(a) => (
            <NativeSelect {...a} value={f.type} onChange={(e) => set("type", e.target.value as CriteriaType)}>
              {CRITERIA_TYPES.map((t) => (
                <option key={t} value={t}>
                  {CRITERIA_LABEL[t]}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
        <Field id={`${p}-threshold`} label="Threshold" error={err("threshold")}>
          {(a) => <TextInput {...a} type="number" inputMode="numeric" min={0} value={f.threshold} onChange={(e) => set("threshold", e.target.value)} />}
        </Field>
        <Field id={`${p}-mode`} label="Exam mode" optional hint={MODE_TYPES.includes(f.type) ? undefined : "Not used by this type."}>
          {(a) => (
            <NativeSelect {...a} value={f.mode} disabled={!MODE_TYPES.includes(f.type)} onChange={(e) => set("mode", e.target.value as ExamMode | "")}>
              <option value="">Any mode</option>
              {MODES.map((m) => (
                <option key={m} value={m}>
                  {MODE_LABEL[m]}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
      </fieldset>
      <div className="grid items-end gap-4 sm:grid-cols-2">
        <Field id={`${p}-sort`} label="Sort order" error={err("sort_order")}>
          {(a) => <TextInput {...a} type="number" inputMode="numeric" value={f.sort_order} onChange={(e) => set("sort_order", e.target.value)} />}
        </Field>
        <Checkbox label="Active (learners can earn it)" checked={f.active} onChange={(e) => set("active", e.target.checked)} />
      </div>
      {Object.keys(errors).length ? <FormError message="Check the highlighted fields." /> : null}
      <MutationFeedback status={save.status} error={save.error} />
      <DialogFooter>
        <DialogClose asChild>
          <Button variant="secondary">Cancel</Button>
        </DialogClose>
        <Button type="submit" variant="primary" loading={save.isPending}>
          {item ? "Save changes" : `Create ${COPY[kind].singular}`}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** C16 Achievement Management and C18 Reward Management share one CRUD screen. */
export function CriteriaScreen({ kind }: { kind: Kind }) {
  const copy = COPY[kind];
  const key = kind === "achievements" ? qk.admin.achievements : qk.admin.rewards;
  const q = useAdminQuery<CriteriaItem[]>(key, `/admin/${kind}`);
  const [editing, setEditing] = React.useState<CriteriaItem | null | "new">(null);
  const [deleting, setDeleting] = React.useState<CriteriaItem | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const del = useAdminMutation<CriteriaItem, void>("del", (v) => `/admin/${kind}/${v.id}`, [key], {
    onSuccess: (_r, v) => {
      setDeleting(null);
      setNotice(`Deleted "${v.name}".`);
    },
  });
  const toggle = useAdminMutation<CriteriaItem, CriteriaItem>("put", (v) => `/admin/${kind}/${v.id}`, [key], {
    body: (v) => ({ active: !v.active }),
    onSuccess: (r) => setNotice(`${r.name} is now ${r.active ? "active" : "inactive"}.`),
  });
  const items = React.useMemo(() => [...(q.data ?? [])].sort((a, b) => a.sort_order - b.sort_order), [q.data]);
  const nextSort = items.reduce((m, i) => Math.max(m, i.sort_order), 0) + 1;
  const open = editing !== null;

  return (
    <AdminPage
      title={copy.title}
      description={copy.description}
      actions={
        <Button variant="primary" onClick={() => { setNotice(null); setEditing("new"); }}>
          <Plus aria-hidden /> New {copy.singular}
        </Button>
      }
    >
      {kind === "rewards" ? <RewardsTabs /> : null}
      <p role="status" className="min-h-5 text-sm font-semibold text-success">
        {notice}
      </p>
      {toggle.isError ? <FormError message={errorText(toggle.error)} /> : null}
      <TableFrame>
        {q.isPending ? (
          <div className="p-4"><SkeletonRows rows={4} /></div>
        ) : q.isError ? (
          <div className="p-4">
            <ErrorState message={ADMIN_FEEDBACK.loadFailed(copy.title.toLowerCase())} error={q.error} onRetry={() => q.refetch()} retrying={q.isRefetching} />
          </div>
        ) : items.length === 0 ? (
          <div className="p-4"><EmptyState>No {kind} yet. Create one to recognise learner milestones.</EmptyState></div>
        ) : (
          <Table>
            <TableCaption>{copy.title}: name, criteria, status and actions</TableCaption>
            <TableHeader className={thead}>
              <TableRow>
                <TableHead scope="col" className={`w-12 ${wideCell}`}>#</TableHead>
                <TableHead scope="col">Name</TableHead>
                <TableHead scope="col" className={wideCell}>Criteria</TableHead>
                <TableHead scope="col">Status</TableHead>
                <TableHead scope="col"><span className="sr-only">Actions</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((it) => (
                <TableRow key={it.id}>
                  <TableCell className={`text-ink-3 ${wideCell}`}>{it.sort_order}</TableCell>
                  <TableHead scope="row" className="font-normal text-ink">
                    <span className="block font-semibold">{it.name}</span>
                    <span className="hidden text-xs text-ink-3 md:block">{it.code}</span>
                    {it.requirement ? <span className="hidden text-xs text-ink-2 md:block">{it.requirement}</span> : null}
                    <PhoneMeta>{criteriaSummary(it.criteria)}</PhoneMeta>
                  </TableHead>
                  <TableCell className={wideCell}>{criteriaSummary(it.criteria)}</TableCell>
                  <TableCell>
                    {it.active ? <StatusTag tone="success">Active</StatusTag> : <StatusTag tone="neutral">Inactive</StatusTag>}
                  </TableCell>
                  <TableCell>
                    <div className="-my-1.5 flex justify-end">
                      <Button variant="ghost" size="icon" aria-label={`Edit ${it.name}`} onClick={() => { setNotice(null); setEditing(it); }}>
                        <Pencil aria-hidden />
                      </Button>
                      <RowMenu
                        name={it.name}
                        actions={[
                          { label: it.active ? "Deactivate" : "Activate", icon: Power, disabled: toggle.isPending, onSelect: () => toggle.mutate(it) },
                          { label: `Delete ${copy.singular}`, icon: Trash2, tone: "danger", separated: true, onSelect: () => { del.reset(); setDeleting(it); } },
                        ]}
                      />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </TableFrame>

      <Dialog open={open} onOpenChange={(o) => { if (!o && confirmLeave()) setEditing(null); }}>
        <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto">
          <DialogTitle>{editing === "new" ? `New ${copy.singular}` : `Edit ${copy.singular}`}</DialogTitle>
          <DialogDescription>Criteria are checked by the server when a learner finishes an exam.</DialogDescription>
          {open ? (
            <CriteriaForm
              key={editing === "new" ? "new" : editing.id}
              kind={kind}
              item={editing === "new" ? null : editing}
              nextSort={nextSort}
              onDone={() => {
                setNotice(editing === "new" ? `Created ${copy.singular}.` : ADMIN_FEEDBACK.saved);
                setEditing(null);
              }}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${copy.singular}?`}
        description={
          <p>
            &ldquo;{deleting?.name}&rdquo; will be removed. To keep what learners already earned visible, consider deactivating it instead.
          </p>
        }
        confirmLabel="Delete"
        destructive
        pending={del.isPending}
        error={del.error}
        onConfirm={() => deleting && del.mutate(deleting)}
      />
    </AdminPage>
  );
}
