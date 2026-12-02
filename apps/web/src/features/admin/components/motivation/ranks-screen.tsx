"use client";

import * as React from "react";
import { Plus, Trash2 } from "lucide-react";
import type { RankItem } from "@sulong/contracts";
import { useAdminMutation, useAdminQuery } from "@/features/admin/api/admin";
import { AdminPage, MutationFeedback, TableFrame, fieldErrors, thead, wideCell } from "@/features/admin/components/common";
import { useUnsavedChanges } from "@/features/admin/hooks/use-unsaved-changes";
import { Button } from "@/shared/ui/button";
import { FormError, TextInput } from "@/shared/ui/field";
import { SkeletonRows } from "@/shared/ui/skeleton";
import { ErrorState } from "@/shared/ui/states";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";
import { ADMIN_FEEDBACK, ADMIN_TERMS } from "@/shared/content";
import { qk } from "@/shared/lib/query";
import { RewardsTabs } from "./shared";

type Row = { key: number; name: string; min_xp: string };

/** Mirrors the API: at least one rank, one at 0 XP, names 1–60 chars and unique, thresholds unique and ≥ 0. */
export function validateRanks(rows: { name: string; min_xp: string }[]): Record<string, string> {
  const e: Record<string, string> = {};
  if (rows.length === 0) e.ranks = "Add at least one rank.";
  const names = new Set<string>();
  const mins = new Set<number>();
  rows.forEach((r, i) => {
    const n = r.name.trim();
    if (n.length < 1 || n.length > 60) e[`${i}.name`] = "Enter a name of 1 to 60 characters.";
    else if (names.has(n.toLowerCase())) e[`${i}.name`] = "Rank names must be unique.";
    names.add(n.toLowerCase());
    const m = Number(r.min_xp);
    if (r.min_xp.trim() === "" || !Number.isInteger(m) || m < 0) e[`${i}.min_xp`] = "Use a whole number of 0 or more.";
    else if (mins.has(m)) e[`${i}.min_xp`] = "Thresholds must be unique.";
    mins.add(m);
  });
  if (rows.length && !rows.some((r) => r.min_xp.trim() !== "" && Number(r.min_xp) === 0)) e.ranks = "One rank must start at 0 XP.";
  return e;
}

let seq = 0;
const toRows = (items: RankItem[]): Row[] =>
  [...items].sort((a, b) => a.min_xp - b.min_xp).map((r) => ({ key: ++seq, name: r.name, min_xp: String(r.min_xp) }));

function RanksForm({ items }: { items: RankItem[] }) {
  const initial = React.useMemo(() => toRows(items), [items]);
  const [rows, setRows] = React.useState(initial);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const strip = (rs: Row[]) => JSON.stringify(rs.map(({ name, min_xp }) => ({ name, min_xp })));
  const dirty = strip(rows) !== strip(initial);
  useUnsavedChanges(dirty);
  const save = useAdminMutation<RankItem[], RankItem[]>("put", "/admin/ranks", [qk.admin.ranks]);
  const server = fieldErrors(save.error);
  const err = (k: string) => errors[k] ?? server[k];
  const set = (i: number, patch: Partial<Row>) => {
    if (save.isSuccess) save.reset();
    setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  };
  const addRow = () => {
    const top = rows.reduce((m, r) => Math.max(m, Number(r.min_xp) || 0), 0);
    setRows((rs) => [...rs, { key: ++seq, name: "", min_xp: String(top + 1000) }]);
  };

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const v = validateRanks(rows);
        setErrors(v);
        if (Object.keys(v).length) return;
        const sorted = [...rows].sort((a, b) => Number(a.min_xp) - Number(b.min_xp));
        setRows(sorted);
        save.mutate(sorted.map((r) => ({ name: r.name.trim(), min_xp: Number(r.min_xp) })));
      }}
    >
      <TableFrame>
        <Table>
          <TableCaption>Rank ladder: name and the total XP at which a learner reaches it</TableCaption>
          <TableHeader className={thead}>
            <TableRow>
              <TableHead scope="col" className={`w-12 ${wideCell}`}>#</TableHead>
              <TableHead scope="col" className="min-w-36">Name</TableHead>
              <TableHead scope="col" className="w-32 md:w-52">Minimum total XP</TableHead>
              <TableHead scope="col" className="w-16"><span className="sr-only">Remove</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r, i) => {
              const nErr = err(`${i}.name`);
              const mErr = err(`${i}.min_xp`);
              const label = r.name.trim() || `rank ${i + 1}`;
              return (
                <TableRow key={r.key}>
                  <TableCell className={`text-ink-3 ${wideCell}`}>{i + 1}</TableCell>
                  <TableCell>
                    <TextInput
                      aria-label={`Rank ${i + 1} name`}
                      value={r.name}
                      maxLength={60}
                      aria-invalid={nErr ? true : undefined}
                      aria-describedby={nErr ? `rank-${r.key}-n` : undefined}
                      onChange={(e) => set(i, { name: e.target.value })}
                    />
                    {nErr ? <p id={`rank-${r.key}-n`} className="mt-1 text-xs font-semibold text-danger">{nErr}</p> : null}
                  </TableCell>
                  <TableCell>
                    <TextInput
                      aria-label={`${label} minimum XP`}
                      type="number"
                      inputMode="numeric"
                      min={0}
                      value={r.min_xp}
                      aria-invalid={mErr ? true : undefined}
                      aria-describedby={mErr ? `rank-${r.key}-m` : undefined}
                      onChange={(e) => set(i, { min_xp: e.target.value })}
                    />
                    {mErr ? <p id={`rank-${r.key}-m`} className="mt-1 text-xs font-semibold text-danger">{mErr}</p> : null}
                  </TableCell>
                  <TableCell>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Remove ${label}`}
                      disabled={rows.length <= 1}
                      onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}
                    >
                      <Trash2 aria-hidden />
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableFrame>
      <div>
        <Button variant="secondary" onClick={addRow}>
          <Plus aria-hidden /> Add rank
        </Button>
      </div>
      <p className="text-sm text-ink-2">
        Ranks follow total XP, so a change applies to every learner immediately. Saving sorts the list by minimum XP and replaces the whole ladder.
      </p>
      {err("ranks") ? <FormError message={err("ranks")} /> : Object.keys(errors).length ? <FormError message="Check the highlighted ranks." /> : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="primary" loading={save.isPending} disabled={!dirty && !save.isPending}>
          Save ranks
        </Button>
        <Button type="button" variant="ghost" disabled={!dirty} onClick={() => { setRows(initial); setErrors({}); }}>
          Discard changes
        </Button>
        <MutationFeedback status={save.status} error={save.error} success={ADMIN_FEEDBACK.saved} />
      </div>
    </form>
  );
}

/** C15 Rank Management. */
export function RanksScreen() {
  const q = useAdminQuery<RankItem[]>(qk.admin.ranks, "/admin/ranks");
  return (
    <AdminPage title={ADMIN_TERMS.ranks} description="Rank names and the total XP needed to reach each one.">
      <RewardsTabs />
      {q.isPending ? (
        <TableFrame className="p-4"><SkeletonRows rows={6} /></TableFrame>
      ) : q.isError ? (
        <ErrorState message={ADMIN_FEEDBACK.loadFailed("ranks")} error={q.error} onRetry={() => q.refetch()} retrying={q.isRefetching} />
      ) : (
        <RanksForm items={q.data} />
      )}
    </AdminPage>
  );
}
