"use client";

import * as React from "react";
import { Pencil, Plus, Power, Trash2 } from "lucide-react";
import { z } from "zod";
import type { AdminGoal, GoalBody, GoalKind, GoalPeriod } from "@sulong/contracts";
import { useAdminMutation, useAdminQuery } from "@/features/admin/api/admin";
import { AdminPage, ConfirmDialog, MutationFeedback, PhoneMeta, RowMenu, TableFrame, errorText, fieldErrors, thead, wideCell } from "@/features/admin/components/common";
import { confirmLeave, useUnsavedChanges } from "@/features/admin/hooks/use-unsaved-changes";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/shared/ui/dialog";
import { Checkbox, Field, FormError, NativeSelect, TextInput } from "@/shared/ui/field";
import { SkeletonRows } from "@/shared/ui/skeleton";
import { EmptyState, ErrorState } from "@/shared/ui/states";
import { StatusTag } from "@/shared/ui/status-tag";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";
import { ADMIN_FEEDBACK, ADMIN_TERMS, GOAL_KIND_LABEL, GOAL_PERIOD_LABEL } from "@/shared/content";
import { num, xp } from "@/shared/lib/format";
import { qk } from "@/shared/lib/query";
import { zodFields } from "./shared";

const KINDS = Object.keys(GOAL_KIND_LABEL) as GoalKind[];
const PERIODS: GoalPeriod[] = ["daily", "weekly"];

const schema = z.object({
  title: z.string().trim().min(1, "Enter a title.").max(120, "Keep the title to 120 characters."),
  period: z.enum(["daily", "weekly"]),
  kind: z.enum(KINDS as [GoalKind, ...GoalKind[]]),
  target: z.number({ error: "Enter a whole number." }).int("Enter a whole number.").min(1, "Use 1 or more.").max(100_000, "Use 100,000 or less."),
  xp: z.number({ error: "Enter a whole number." }).int("Enter a whole number.").min(0, "Use 0 or more.").max(100_000, "Use 100,000 or less."),
  active: z.boolean(),
  sort_order: z.number({ error: "Enter a whole number." }).int("Enter a whole number."),
});

type FormState = { title: string; period: GoalPeriod; kind: GoalKind; target: string; xp: string; active: boolean; sort_order: string };

const toNum = (v: string) => (v.trim() === "" ? NaN : Number(v));

function GoalForm({ goal, nextSort, onDone }: { goal: AdminGoal | null; nextSort: number; onDone: () => void }) {
  const initial = React.useMemo<FormState>(
    () => ({
      title: goal?.title ?? "",
      period: goal?.period ?? "daily",
      kind: goal?.kind ?? "answer_questions",
      target: String(goal?.target ?? 10),
      xp: String(goal?.xp ?? 50),
      active: goal?.active ?? true,
      sort_order: String(goal?.sort_order ?? nextSort),
    }),
    [goal, nextSort],
  );
  const [f, setF] = React.useState(initial);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  useUnsavedChanges(JSON.stringify(f) !== JSON.stringify(initial));
  const save = useAdminMutation<GoalBody, AdminGoal>(goal ? "put" : "post", goal ? `/admin/goals/${goal.id}` : "/admin/goals", [qk.admin.goals], {
    onSuccess: () => onDone(),
  });
  const server = fieldErrors(save.error);
  const err = (k: string) => errors[k] ?? server[k] ?? null;
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setF((s) => ({ ...s, [k]: v }));
  const p = `goal-${goal?.id ?? "new"}`;

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const parsed = schema.safeParse({ ...f, target: toNum(f.target), xp: toNum(f.xp), sort_order: toNum(f.sort_order) });
        if (!parsed.success) return setErrors(zodFields(parsed.error));
        setErrors({});
        save.mutate({ ...parsed.data, title: parsed.data.title.trim() });
      }}
    >
      <Field id={`${p}-title`} label="Title" hint={'Learners see this, for example "Answer 20 questions".'} error={err("title")}>
        {(a) => <TextInput {...a} value={f.title} onChange={(e) => set("title", e.target.value)} />}
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id={`${p}-period`} label="Period" error={err("period")}>
          {(a) => (
            <NativeSelect {...a} value={f.period} onChange={(e) => set("period", e.target.value as GoalPeriod)}>
              {PERIODS.map((x) => (
                <option key={x} value={x}>{GOAL_PERIOD_LABEL[x]}</option>
              ))}
            </NativeSelect>
          )}
        </Field>
        <Field id={`${p}-kind`} label="Counts" error={err("kind")}>
          {(a) => (
            <NativeSelect {...a} value={f.kind} onChange={(e) => set("kind", e.target.value as GoalKind)}>
              {KINDS.map((k) => (
                <option key={k} value={k}>{GOAL_KIND_LABEL[k]}</option>
              ))}
            </NativeSelect>
          )}
        </Field>
        <Field
          id={`${p}-target`}
          label="Target"
          hint={f.period === "daily" ? "Daily targets scale with the learner's goal size: Light ×0.5, Intensive ×2." : undefined}
          error={err("target")}
        >
          {(a) => <TextInput {...a} type="number" inputMode="numeric" min={1} value={f.target} onChange={(e) => set("target", e.target.value)} />}
        </Field>
        <Field id={`${p}-xp`} label="XP on completion" error={err("xp")}>
          {(a) => <TextInput {...a} type="number" inputMode="numeric" min={0} value={f.xp} onChange={(e) => set("xp", e.target.value)} />}
        </Field>
        <Field id={`${p}-sort`} label="Sort order" error={err("sort_order")}>
          {(a) => <TextInput {...a} type="number" inputMode="numeric" value={f.sort_order} onChange={(e) => set("sort_order", e.target.value)} />}
        </Field>
        <div className="flex items-end">
          <Checkbox label="Active (shown to learners)" checked={f.active} onChange={(e) => set("active", e.target.checked)} />
        </div>
      </div>
      {Object.keys(errors).length ? <FormError message="Check the highlighted fields." /> : null}
      <MutationFeedback status={save.status} error={save.error} />
      <DialogFooter>
        <DialogClose asChild>
          <Button variant="secondary">Cancel</Button>
        </DialogClose>
        <Button type="submit" variant="primary" loading={save.isPending}>
          {goal ? "Save changes" : "Create goal"}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** C17 Goal Management: Daily and Weekly Goals, their targets and XP. */
export function GoalsScreen() {
  const q = useAdminQuery<AdminGoal[]>(qk.admin.goals, "/admin/goals");
  const [editing, setEditing] = React.useState<AdminGoal | null | "new">(null);
  const [deleting, setDeleting] = React.useState<AdminGoal | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const del = useAdminMutation<AdminGoal, void>("del", (g) => `/admin/goals/${g.id}`, [qk.admin.goals], {
    onSuccess: (_r, g) => {
      setDeleting(null);
      setNotice(`Deleted "${g.title}".`);
    },
  });
  const toggle = useAdminMutation<AdminGoal, AdminGoal>("put", (g) => `/admin/goals/${g.id}`, [qk.admin.goals], {
    body: (g) => ({ active: !g.active }),
    onSuccess: (g) => setNotice(`${g.title} is now ${g.active ? "active" : "inactive"}.`),
  });
  const all = q.data ?? [];
  const nextSort = all.reduce((m, g) => Math.max(m, g.sort_order), 0) + 1;

  return (
    <AdminPage
      title={ADMIN_TERMS.goals}
      description="Daily and Weekly Goals advance when a learner finishes an exam. Completing a goal awards its XP once per period."
      actions={
        <Button variant="primary" onClick={() => { setNotice(null); setEditing("new"); }}>
          <Plus aria-hidden /> New goal
        </Button>
      }
    >
      <p role="status" className="min-h-5 text-sm font-semibold text-success">{notice}</p>
      {toggle.isError ? <FormError message={errorText(toggle.error)} /> : null}
      {q.isPending ? (
        <TableFrame className="p-4"><SkeletonRows rows={4} /></TableFrame>
      ) : q.isError ? (
        <ErrorState message={ADMIN_FEEDBACK.loadFailed("goals")} error={q.error} onRetry={() => q.refetch()} retrying={q.isRefetching} />
      ) : (
        PERIODS.map((period) => {
          const rows = all.filter((g) => g.period === period).sort((a, b) => a.sort_order - b.sort_order);
          return (
            <section key={period} aria-labelledby={`goals-${period}`} className="flex flex-col gap-2">
              <h2 id={`goals-${period}`} className="text-lg font-bold">{GOAL_PERIOD_LABEL[period]}</h2>
              <TableFrame>
                {rows.length === 0 ? (
                  <div className="p-4"><EmptyState>No {GOAL_PERIOD_LABEL[period]} yet.</EmptyState></div>
                ) : (
                  <Table>
                    <TableCaption>{GOAL_PERIOD_LABEL[period]}: title, what counts, target, XP and status</TableCaption>
                    <TableHeader className={thead}>
                      <TableRow>
                        <TableHead scope="col">Title</TableHead>
                        <TableHead scope="col" className={wideCell}>Counts</TableHead>
                        <TableHead scope="col" className={`text-right ${wideCell}`}>Target</TableHead>
                        <TableHead scope="col" className={`text-right ${wideCell}`}>XP</TableHead>
                        <TableHead scope="col">Status</TableHead>
                        <TableHead scope="col"><span className="sr-only">Actions</span></TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {rows.map((g) => (
                        <TableRow key={g.id}>
                          <TableHead scope="row" className="font-semibold text-ink">
                            {g.title}
                            <PhoneMeta>
                              Target {num(g.target)} · {xp(g.xp)}
                            </PhoneMeta>
                          </TableHead>
                          <TableCell className={wideCell}>{GOAL_KIND_LABEL[g.kind] ?? g.kind}</TableCell>
                          <TableCell className={`text-right ${wideCell}`}>{num(g.target)}</TableCell>
                          <TableCell className={`text-right ${wideCell}`}>{xp(g.xp)}</TableCell>
                          <TableCell>{g.active ? <StatusTag tone="success">Active</StatusTag> : <StatusTag>Inactive</StatusTag>}</TableCell>
                          <TableCell>
                            <div className="-my-1.5 flex justify-end">
                              <Button variant="ghost" size="icon" aria-label={`Edit ${g.title}`} onClick={() => { setNotice(null); setEditing(g); }}>
                                <Pencil aria-hidden />
                              </Button>
                              <RowMenu
                                name={g.title}
                                actions={[
                                  { label: g.active ? "Deactivate" : "Activate", icon: Power, disabled: toggle.isPending, onSelect: () => toggle.mutate(g) },
                                  { label: "Delete goal", icon: Trash2, tone: "danger", separated: true, onSelect: () => { del.reset(); setDeleting(g); } },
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
            </section>
          );
        })
      )}

      <Dialog open={editing !== null} onOpenChange={(o) => { if (!o && confirmLeave()) setEditing(null); }}>
        <DialogContent className="max-h-[90dvh] max-w-xl overflow-y-auto">
          <DialogTitle>{editing === "new" ? "New goal" : "Edit goal"}</DialogTitle>
          <DialogDescription>Changes are written to the audit log.</DialogDescription>
          {editing !== null ? (
            <GoalForm
              key={editing === "new" ? "new" : editing.id}
              goal={editing === "new" ? null : editing}
              nextSort={nextSort}
              onDone={() => {
                setNotice(editing === "new" ? "Created goal." : ADMIN_FEEDBACK.saved);
                setEditing(null);
              }}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete goal?"
        description={<p>&ldquo;{deleting?.title}&rdquo; will no longer be shown to learners. Deactivating keeps it for later.</p>}
        confirmLabel="Delete"
        destructive
        pending={del.isPending}
        error={del.error}
        onConfirm={() => deleting && del.mutate(deleting)}
      />
    </AdminPage>
  );
}
