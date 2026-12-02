"use client";

import * as React from "react";
import type { LevelConfig } from "@sulong/contracts";
import { useAdminMutation, useAdminQuery } from "@/features/admin/api/admin";
import { AdminPage, MutationFeedback, TableFrame, fieldErrors, thead, wideCell } from "@/features/admin/components/common";
import { useUnsavedChanges } from "@/features/admin/hooks/use-unsaved-changes";
import { levelPreview } from "@/features/admin/lib/levels";
import { Button } from "@/shared/ui/button";
import { Details } from "@/shared/ui/disclosure";
import { Field, TextInput } from "@/shared/ui/field";
import { Section, SectionHeader } from "@/shared/ui/section";
import { SkeletonRows } from "@/shared/ui/skeleton";
import { ErrorState } from "@/shared/ui/states";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";
import { ADMIN_FEEDBACK, ADMIN_TERMS } from "@/shared/content";
import { num, xp } from "@/shared/lib/format";
import { qk } from "@/shared/lib/query";
import { RewardsTabs } from "./shared";

function validate(base: string, growth: string): Record<string, string> {
  const e: Record<string, string> = {};
  const b = Number(base);
  const g = Number(growth);
  if (base.trim() === "" || !Number.isInteger(b) || b < 1 || b > 1_000_000) e.base_xp = "Use a whole number from 1 to 1,000,000.";
  if (growth.trim() === "" || !Number.isFinite(g) || g < 0 || g > 500) e.growth_pct = "Use a number from 0 to 500.";
  return e;
}

function LevelsForm({ config }: { config: LevelConfig }) {
  const [base, setBase] = React.useState(String(config.base_xp));
  const [growth, setGrowth] = React.useState(String(config.growth_pct));
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const dirty = Number(base) !== config.base_xp || Number(growth) !== config.growth_pct || base.trim() === "" || growth.trim() === "";
  useUnsavedChanges(dirty);
  const save = useAdminMutation<LevelConfig, LevelConfig>("put", "/admin/levels", [qk.admin.levels]);
  const server = fieldErrors(save.error);
  const live = validate(base, growth);
  const previewOk = Object.keys(live).length === 0;
  const rows = previewOk ? levelPreview(Number(base), Number(growth), 10) : [];
  const current = levelPreview(config.base_xp, config.growth_pct, 10);
  const touch = () => save.isSuccess && save.reset();

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
      <Section aria-labelledby="lv-curve">
        <SectionHeader id="lv-curve" title="Curve" />
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            setErrors(live);
            if (!previewOk) return;
            save.mutate({ base_xp: Number(base), growth_pct: Number(growth) });
          }}
        >
          <Field id="lv-base" label="Base XP" hint="XP needed to go from level 1 to level 2." error={errors.base_xp ?? server.base_xp}>
            {(a) => (
              <TextInput {...a} type="number" inputMode="numeric" min={1} value={base} onChange={(e) => { touch(); setBase(e.target.value); }} />
            )}
          </Field>
          <Field id="lv-growth" label="Growth per level (%)" hint="Each level needs this much more XP than the one before." error={errors.growth_pct ?? server.growth_pct}>
            {(a) => (
              <TextInput {...a} type="number" inputMode="decimal" min={0} max={500} step="0.5" value={growth} onChange={(e) => { touch(); setGrowth(e.target.value); }} />
            )}
          </Field>
          <Details label="How levels are calculated" openLabel="Hide formula">
            <p className="text-xs text-ink-2">
              XP for level n to n+1 = round(base × (1 + growth/100)<sup>n−1</sup>). Levels follow total XP, so a change re-levels every learner immediately; no XP is lost.
            </p>
          </Details>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" variant="primary" loading={save.isPending} disabled={!dirty && !save.isPending}>
              Save levels
            </Button>
            <MutationFeedback status={save.status} error={save.error} success={ADMIN_FEEDBACK.saved} />
          </div>
        </form>
      </Section>

      <Section aria-labelledby="lv-preview">
        <SectionHeader id="lv-preview" title="Preview" meta="First 10 levels" />
        {previewOk ? (
          <TableFrame>
            <Table>
              <TableCaption>First 10 level thresholds with the values being edited, compared with the saved curve</TableCaption>
              <TableHeader className={thead}>
                <TableRow>
                  <TableHead scope="col">Level</TableHead>
                  <TableHead scope="col" className="text-right">Reached at total XP</TableHead>
                  <TableHead scope="col" className={`text-right ${wideCell}`}>XP to next level</TableHead>
                  <TableHead scope="col" className="text-right">Saved threshold</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody aria-live="polite">
                {rows.map((r, i) => {
                  const was = current[i].threshold;
                  const diff = r.threshold - was;
                  return (
                    <TableRow key={r.level}>
                      <TableHead scope="row" className="text-ink">Level {r.level}</TableHead>
                      <TableCell className="text-right font-semibold">{xp(r.threshold)}</TableCell>
                      <TableCell className={`text-right ${wideCell}`}>{num(r.toNext)}</TableCell>
                      <TableCell className="text-right text-ink-2">
                        {num(was)}
                        {diff !== 0 ? <span className="ml-1 text-xs">({diff > 0 ? "+" : "−"}{num(Math.abs(diff))})</span> : null}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableFrame>
        ) : (
          <p className="text-sm text-ink-2">Enter valid values to see the preview.</p>
        )}
      </Section>
    </div>
  );
}

/** Levels editor: base XP and growth with a live preview of the first 10 thresholds. */
export function LevelsScreen() {
  const q = useAdminQuery<LevelConfig>(qk.admin.levels, "/admin/levels");
  return (
    <AdminPage title={ADMIN_TERMS.levels} description="How much XP each level takes. Learners see their level and progress to the next.">
      <RewardsTabs />
      {q.isPending ? (
        <TableFrame className="p-4"><SkeletonRows rows={5} /></TableFrame>
      ) : q.isError ? (
        <ErrorState message={ADMIN_FEEDBACK.loadFailed("the level curve")} error={q.error} onRetry={() => q.refetch()} retrying={q.isRefetching} />
      ) : (
        <LevelsForm config={q.data} />
      )}
    </AdminPage>
  );
}
