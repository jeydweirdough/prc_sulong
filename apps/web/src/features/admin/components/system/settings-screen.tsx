"use client";

import * as React from "react";
import type { SystemSettings } from "@sulong/contracts";
import { useAdminMutation, useAdminQuery } from "@/features/admin/api/admin";
import { AdminPage, MutationFeedback, fieldErrors } from "@/features/admin/components/common";
import { useUnsavedChanges } from "@/features/admin/hooks/use-unsaved-changes";
import { Button } from "@/shared/ui/button";
import { Field, FormError, TextArea, TextInput } from "@/shared/ui/field";
import { CollapsibleSection } from "@/shared/ui/disclosure";
import { Section } from "@/shared/ui/section";
import { SkeletonRows } from "@/shared/ui/skeleton";
import { ErrorState } from "@/shared/ui/states";
import { Switch } from "@/shared/ui/switch";
import { ADMIN_FEEDBACK, ADMIN_TERMS } from "@/shared/content";
import { qk } from "@/shared/lib/query";

/**
 * Keys the API accepts (apps/api/README.md, Settings), with types and ranges mirrored for
 * inline checks. The server re-validates and answers 422 with fields.<key>, shown on the field.
 */
const KNOWN: Record<string, { label: string; hint: string; min: number; max: number; integer?: boolean }> = {
  "readiness.passing_mark": { label: "Passing mark (%)", hint: "Exam Readiness target, 0 to 100. The LET default must be verified with PRC.", min: 0, max: 100, integer: true },
  "readiness.part_floor": { label: "Part floor (%)", hint: "Parts below this are flagged in Exam Readiness. 0 to 100.", min: 0, max: 100, integer: true },
  "readiness.mock_recency_decay": { label: "Mock recency decay", hint: "Weight kept by each older Mock Board Exam, 0.01 to 1.", min: 0.01, max: 1 },
  "readiness.practice_weight": { label: "Practice weight", hint: "How much Practice and Challenge accuracy counts beside mocks, 0 to 10.", min: 0, max: 10 },
  "mastery.min_answers": { label: "Mastery: minimum answers", hint: "Answers in a subject before mastery can be awarded, 1 to 100,000.", min: 1, max: 100000, integer: true },
  "mastery.accuracy_pct": { label: "Mastery: accuracy (%)", hint: "Accuracy needed for subject mastery, 0 to 100.", min: 0, max: 100, integer: true },
  "review.set_size": { label: "Review set size", hint: "Questions in one Review set, 1 to 100.", min: 1, max: 100, integer: true },
};

/** Shown but never sent: the server rejects writes to these. */
const READ_ONLY = new Set(["dev.sample_seed"]);

type Kind = "number" | "boolean" | "string" | "json";
const kindOf = (v: unknown): Kind => (typeof v === "number" ? "number" : typeof v === "boolean" ? "boolean" : typeof v === "string" ? "string" : "json");

type Draft = Record<string, string | boolean>;

function toDraft(s: SystemSettings): Draft {
  const d: Draft = {};
  for (const [k, v] of Object.entries(s)) {
    const kind = kindOf(v);
    d[k] = kind === "boolean" ? (v as boolean) : kind === "json" ? JSON.stringify(v, null, 2) : String(v);
  }
  return d;
}

/** Converts edited values back to JSON and returns only changed keys, or field errors. */
export function settingsChanges(original: SystemSettings, draft: Draft): { changes: SystemSettings; errors: Record<string, string> } {
  const changes: SystemSettings = {};
  const errors: Record<string, string> = {};
  for (const [k, orig] of Object.entries(original)) {
    if (READ_ONLY.has(k)) continue;
    const raw = draft[k];
    const kind = kindOf(orig);
    let value: unknown;
    if (kind === "boolean") value = raw;
    else if (kind === "number") {
      const n = Number(raw);
      if (typeof raw !== "string" || raw.trim() === "" || !Number.isFinite(n)) {
        errors[k] = "Enter a number.";
        continue;
      }
      const range = KNOWN[k];
      if (range && (n < range.min || n > range.max || (range.integer && !Number.isInteger(n)))) {
        errors[k] = `Use ${range.integer ? "a whole number" : "a number"} from ${range.min} to ${range.max}.`;
        continue;
      }
      value = n;
    } else if (kind === "string") value = raw;
    else {
      try {
        value = JSON.parse(String(raw));
      } catch {
        errors[k] = "Enter valid JSON.";
        continue;
      }
      if (value === null) {
        errors[k] = "Value must not be empty.";
        continue;
      }
    }
    if (JSON.stringify(value) !== JSON.stringify(orig)) changes[k] = value;
  }
  return { changes, errors };
}

function SettingsForm({ settings }: { settings: SystemSettings }) {
  const initial = React.useMemo(() => toDraft(settings), [settings]);
  const [draft, setDraft] = React.useState<Draft>(initial);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [savedCount, setSavedCount] = React.useState(0);
  const [reveal, setReveal] = React.useState(0);
  // Keys the admin touched, including ones that do not validate yet, so Save stays available and shows the error.
  const edited = Object.keys(initial).filter((k) => JSON.stringify(draft[k]) !== JSON.stringify(initial[k]));
  const n = edited.length;
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);
  useUnsavedChanges(dirty);
  const save = useAdminMutation<SystemSettings, SystemSettings>("put", "/admin/settings", [qk.admin.settings, ["admin", "audit-logs"]]);
  const server = fieldErrors(save.error);
  const set = (k: string, v: string | boolean) => {
    if (save.isSuccess) save.reset();
    setDraft((d) => ({ ...d, [k]: v }));
  };
  const keys = Object.keys(settings).sort();
  const groups = keys.reduce<Record<string, string[]>>((acc, k) => {
    const g = k.includes(".") ? k.split(".")[0] : "general";
    (acc[g] ??= []).push(k);
    return acc;
  }, {});

  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        const r = settingsChanges(settings, draft);
        setErrors(r.errors);
        if (Object.keys(r.errors).length) return setReveal((n) => n + 1);
        if (Object.keys(r.changes).length === 0) return;
        setSavedCount(Object.keys(r.changes).length);
        save.mutate(r.changes);
      }}
    >
      {Object.entries(groups).map(([group, ks], gi) => {
        const groupEdited = ks.filter((k) => edited.includes(k)).length;
        const groupError = ks.some((k) => errors[k] ?? server[k]);
        return (
          // One group open at a time by default; a failed save remounts groups with errors open.
          <CollapsibleSection
            key={`${group}-${reveal}`}
            title={group.charAt(0).toUpperCase() + group.slice(1)}
            defaultOpen={gi === 0 || (reveal > 0 && groupError)}
            summary={`${ks.length} ${ks.length === 1 ? "setting" : "settings"}${groupEdited ? ` · ${groupEdited} edited` : ""}`}
          >
            <div className="grid gap-4 md:grid-cols-2">
              {ks.map((k) => {
                const kind = kindOf(settings[k]);
                const meta = KNOWN[k];
                const id = `set-${k.replace(/[^a-z0-9]/gi, "-")}`;
                const label = (
                  <>
                    {meta?.label ?? k} {meta ? <code className="ml-1 text-xs font-normal text-ink-3">{k}</code> : null}
                    {edited.includes(k) ? <span className="ml-2 text-xs font-semibold text-primary">Edited</span> : null}
                  </>
                );
                const error = errors[k] ?? server[k] ?? null;
                const readOnly = READ_ONLY.has(k);
                if (kind === "boolean") {
                  return (
                    <div key={k} className="flex items-center justify-between gap-3">
                      <span id={`${id}-l`} className="text-sm font-semibold">{label}</span>
                      <span className="flex items-center gap-1">
                        <Switch aria-labelledby={`${id}-l`} checked={draft[k] as boolean} onCheckedChange={(c) => set(k, c)} />
                        <span aria-hidden className="text-sm text-ink-2">{draft[k] ? "On" : "Off"}</span>
                      </span>
                    </div>
                  );
                }
                return (
                  <Field key={k} id={id} label={label} hint={readOnly ? "Read-only marker set by the sample data migration." : meta?.hint} error={error} className={kind === "json" ? "md:col-span-2" : undefined}>
                    {(a) =>
                      kind === "json" ? (
                        <TextArea {...a} readOnly={readOnly} rows={4} className="font-mono text-sm" value={draft[k] as string} onChange={(e) => set(k, e.target.value)} />
                      ) : (
                        <TextInput
                          {...a}
                          type={kind === "number" ? "number" : "text"}
                          inputMode={kind === "number" ? "decimal" : undefined}
                          step="any"
                          readOnly={readOnly}
                          min={meta?.min}
                          max={meta?.max}
                          value={draft[k] as string}
                          onChange={(e) => set(k, e.target.value)}
                        />
                      )
                    }
                  </Field>
                );
              })}
            </div>
          </CollapsibleSection>
        );
      })}
      {Object.keys(errors).length || Object.keys(server).length ? <FormError message="Check the highlighted settings." /> : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="primary" loading={save.isPending} disabled={n === 0 && !save.isPending}>
          Save {n ? `${n} ${n === 1 ? "change" : "changes"}` : "changes"}
        </Button>
        <Button type="button" variant="ghost" disabled={!dirty} onClick={() => { setDraft(initial); setErrors({}); }}>
          Discard changes
        </Button>
        <MutationFeedback status={save.status} error={save.error} success={`Saved ${savedCount} ${savedCount === 1 ? "setting" : "settings"}. The change is in the audit log.`} />
      </div>
    </form>
  );
}

/** C23 System Settings: a typed key/value editor. Only changed keys are sent. */
export function SettingsScreen() {
  const q = useAdminQuery<SystemSettings>(qk.admin.settings, "/admin/settings");
  return (
    <AdminPage title={ADMIN_TERMS.settings} description="Values the scoring and study engine reads. Changes take effect immediately." width="narrow">
      {q.isPending ? (
        <Section><SkeletonRows rows={5} /></Section>
      ) : q.isError ? (
        <ErrorState message={ADMIN_FEEDBACK.loadFailed("settings")} error={q.error} onRetry={() => q.refetch()} retrying={q.isRefetching} />
      ) : (
        <SettingsForm settings={q.data} />
      )}
    </AdminPage>
  );
}
