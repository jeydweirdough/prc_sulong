"use client";

import * as React from "react";
import type { XpConfigItem } from "@sulong/contracts";
import { useAdminMutation, useAdminQuery } from "@/features/admin/api/admin";
import { AdminPage, MutationFeedback, TableFrame, fieldErrors, thead } from "@/features/admin/components/common";
import { useUnsavedChanges } from "@/features/admin/hooks/use-unsaved-changes";
import { Button } from "@/shared/ui/button";
import { Details } from "@/shared/ui/disclosure";
import { FormError, TextInput } from "@/shared/ui/field";
import { SkeletonRows } from "@/shared/ui/skeleton";
import { ErrorState } from "@/shared/ui/states";
import { Switch } from "@/shared/ui/switch";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";
import { ADMIN_FEEDBACK, ADMIN_TERMS, xpEventLabel } from "@/shared/content";
import { qk } from "@/shared/lib/query";
import { RewardsTabs } from "./shared";

type Row = { event: string; amount: string; daily_cap: string; enabled: boolean };

const toRows = (items: XpConfigItem[]): Row[] =>
  items.map((i) => ({ event: i.event, amount: String(i.amount), daily_cap: i.daily_cap == null ? "" : String(i.daily_cap), enabled: i.enabled }));

/** Client-side checks mirror the API (amount 0–100000, cap blank or ≥ 0). */
export function validateXpRows(rows: Row[]): Record<string, string> {
  const e: Record<string, string> = {};
  rows.forEach((r, i) => {
    const a = Number(r.amount);
    if (r.amount.trim() === "" || !Number.isInteger(a) || a < 0 || a > 100_000) e[`${i}.amount`] = "Use a whole number from 0 to 100,000.";
    if (r.daily_cap.trim() !== "") {
      const c = Number(r.daily_cap);
      if (!Number.isInteger(c) || c < 0) e[`${i}.daily_cap`] = "Use a whole number of 0 or more, or leave blank for no cap.";
    }
  });
  return e;
}

function XpForm({ items }: { items: XpConfigItem[] }) {
  const initial = React.useMemo(() => toRows(items), [items]);
  const [rows, setRows] = React.useState(initial);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const dirty = JSON.stringify(rows) !== JSON.stringify(initial);
  useUnsavedChanges(dirty);
  const save = useAdminMutation<XpConfigItem[], XpConfigItem[]>("put", "/admin/xp-config", [qk.admin.xpConfig, ["admin", "audit-logs"]]);
  const server = fieldErrors(save.error);
  const err = (k: string) => errors[k] ?? server[k];
  const set = (i: number, patch: Partial<Row>) => {
    if (save.isSuccess) save.reset();
    setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  };
  const changed = rows.filter((r, i) => JSON.stringify(r) !== JSON.stringify(initial[i]));

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const v = validateXpRows(rows);
        setErrors(v);
        if (Object.keys(v).length) return;
        save.mutate(
          rows.map((r) => ({
            event: r.event,
            amount: Number(r.amount),
            daily_cap: r.daily_cap.trim() === "" ? null : Number(r.daily_cap),
            enabled: r.enabled,
          })),
        );
      }}
    >
      <TableFrame>
        <Table>
          <TableCaption>XP per event: amount, daily cap and whether the event awards XP</TableCaption>
          <TableHeader className={thead}>
            <TableRow>
              <TableHead scope="col">Event</TableHead>
              <TableHead scope="col" className="md:w-40">Amount (XP)</TableHead>
              <TableHead scope="col" className="md:w-48">Daily cap (XP)</TableHead>
              <TableHead scope="col" className="md:w-36">Enabled</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r, i) => {
              const label = xpEventLabel(r.event);
              const aErr = err(`${i}.amount`);
              const cErr = err(`${i}.daily_cap`);
              return (
                <TableRow key={r.event}>
                  <TableHead scope="row" className="font-normal text-ink">
                    <span className="block font-semibold">{label}</span>
                    <code className="hidden text-xs text-ink-3 md:inline">{r.event}</code>
                  </TableHead>
                  <TableCell>
                    <TextInput
                      aria-label={`${label} amount`}
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={100000}
                      value={r.amount}
                      aria-invalid={aErr ? true : undefined}
                      aria-describedby={aErr ? `xp-${i}-a-err` : undefined}
                      onChange={(e) => set(i, { amount: e.target.value })}
                    />
                    {aErr ? <p id={`xp-${i}-a-err`} className="mt-1 text-xs font-semibold text-danger">{aErr}</p> : null}
                  </TableCell>
                  <TableCell>
                    <TextInput
                      aria-label={`${label} daily cap`}
                      type="number"
                      inputMode="numeric"
                      min={0}
                      placeholder="No cap"
                      value={r.daily_cap}
                      aria-invalid={cErr ? true : undefined}
                      aria-describedby={cErr ? `xp-${i}-c-err` : undefined}
                      onChange={(e) => set(i, { daily_cap: e.target.value })}
                    />
                    {cErr ? <p id={`xp-${i}-c-err`} className="mt-1 text-xs font-semibold text-danger">{cErr}</p> : null}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1">
                      <Switch checked={r.enabled} onCheckedChange={(c) => set(i, { enabled: c })} aria-label={`${label} enabled`} />
                      <span className="hidden text-sm text-ink-2 md:inline" aria-hidden>{r.enabled ? "On" : "Off"}</span>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableFrame>

      <div className="border border-line bg-surface-2 p-3 text-sm text-ink-2">
        <p className="font-semibold text-ink">Impact</p>
        <p>
          {changed.length
            ? `${changed.length} ${changed.length === 1 ? "event" : "events"} changed: ${changed.map((r) => xpEventLabel(r.event)).join(", ")}.`
            : "No changes yet."}
        </p>
        <Details label="How changes apply" openLabel="Hide">
          <p>
            New values apply to XP earned from the moment you save. XP already in the ledger is never changed, so
            learners keep what they have earned. Correct answers earn XP once per question per day, up to the daily cap.
          </p>
        </Details>
      </div>

      {Object.keys(errors).length ? <FormError message="Check the highlighted values." /> : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="primary" loading={save.isPending} disabled={!dirty && !save.isPending}>
          Save XP values
        </Button>
        <Button type="button" variant="ghost" disabled={!dirty} onClick={() => { setRows(initial); setErrors({}); }}>
          Discard changes
        </Button>
        <MutationFeedback status={save.status} error={save.error} success="Saved. The change is in the audit log." />
      </div>
    </form>
  );
}

/** C14 XP Configuration. */
export function XpConfigScreen() {
  const q = useAdminQuery<XpConfigItem[]>(qk.admin.xpConfig, "/admin/xp-config");
  return (
    <AdminPage title={ADMIN_TERMS.xpConfig} description="XP each event awards, with a daily cap to discourage repetitive farming.">
      <RewardsTabs />
      {q.isPending ? (
        <TableFrame className="p-4"><SkeletonRows rows={6} /></TableFrame>
      ) : q.isError ? (
        <ErrorState message={ADMIN_FEEDBACK.loadFailed("the XP values")} error={q.error} onRetry={() => q.refetch()} retrying={q.isRefetching} />
      ) : (
        <XpForm items={q.data} />
      )}
    </AdminPage>
  );
}
