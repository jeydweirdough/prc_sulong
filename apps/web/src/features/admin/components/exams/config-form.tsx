"use client";

import * as React from "react";
import { AlertTriangle, Plus, Trash2 } from "lucide-react";
import type { ExamMode, FeedbackPolicy } from "@sulong/contracts";
import { useSubjects, useTopics } from "@/features/admin/api/admin";
import { Button } from "@/shared/ui/button";
import { Details } from "@/shared/ui/disclosure";
import { Field, NativeSelect, TextInput } from "@/shared/ui/field";
import { Switch } from "@/shared/ui/switch";
import { ATTEMPT_PERIOD_LABEL, DIFFICULTY_LABEL, FEEDBACK_LABEL, PRC_RULE_NOTE } from "@/shared/content";
import { isTimed, newRule, ruleCountSum, type ConfigErrors, type ConfigValues, type RuleRow } from "./exam-model";

function ToggleRow({
  id,
  label,
  hint,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-1">
      <div className="flex flex-col">
        <label htmlFor={id} className="text-sm font-semibold">
          {label}
        </label>
        {hint ? (
          <span id={`${id}-hint`} className="text-xs text-ink-2">
            {hint}
          </span>
        ) : null}
      </div>
      <div className="flex items-center gap-1">
        <span className="w-8 text-right text-sm text-ink-2" aria-hidden>
          {checked ? "On" : "Off"}
        </span>
        <Switch id={id} checked={checked} onCheckedChange={onChange} aria-describedby={hint ? `${id}-hint` : undefined} />
      </div>
    </div>
  );
}

function RuleEditor({
  rule,
  index,
  error,
  onChange,
  onRemove,
  idPrefix,
}: {
  rule: RuleRow;
  index: number;
  error?: string;
  onChange: (r: RuleRow) => void;
  onRemove: () => void;
  idPrefix: string;
}) {
  const subjects = useSubjects();
  const topics = useTopics(rule.subject_id || null);
  const base = `${idPrefix}-rule-${rule.key}`;
  const n = index + 1;
  return (
    <li className="flex flex-col gap-2 py-3">
      <fieldset className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1.3fr)_minmax(0,1fr)_96px_auto]">
        <legend className="sr-only">Pool rule {n}</legend>
        <Field id={`${base}-subject`} label="Subject">
          {(p) => (
            <NativeSelect
              {...p}
              value={rule.subject_id}
              onChange={(e) => onChange({ ...rule, subject_id: e.target.value, topic_id: "" })}
            >
              <option value="">Any subject</option>
              {subjects.data?.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
        <Field id={`${base}-topic`} label="Topic">
          {(p) => (
            <NativeSelect
              {...p}
              value={rule.topic_id}
              disabled={!rule.subject_id}
              onChange={(e) => onChange({ ...rule, topic_id: e.target.value })}
            >
              <option value="">{rule.subject_id ? "All topics" : "Choose a subject first"}</option>
              {topics.data?.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
        <Field id={`${base}-difficulty`} label="Difficulty">
          {(p) => (
            <NativeSelect
              {...p}
              value={rule.difficulty}
              onChange={(e) => onChange({ ...rule, difficulty: e.target.value as RuleRow["difficulty"] })}
            >
              <option value="">Any</option>
              {(["easy", "medium", "hard"] as const).map((d) => (
                <option key={d} value={d}>
                  {DIFFICULTY_LABEL[d]}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
        <Field id={`${base}-count`} label="Count">
          {(p) => (
            <TextInput
              {...p}
              inputMode="numeric"
              value={rule.count}
              onChange={(e) => onChange({ ...rule, count: e.target.value })}
              aria-invalid={error ? true : undefined}
            />
          )}
        </Field>
        <Button variant="ghost" size="icon" onClick={onRemove} aria-label={`Remove pool rule ${n}`}>
          <Trash2 aria-hidden />
        </Button>
      </fieldset>
      {error ? <p className="text-xs font-semibold text-danger">Rule {n}: {error}</p> : null}
    </li>
  );
}

/** PoolRuleBuilder. The API picks `count` published questions per rule; it has no weighting table. */
export function PoolRulesEditor({
  rules,
  itemCount,
  errors,
  onChange,
  idPrefix,
}: {
  rules: RuleRow[];
  itemCount: string;
  errors: ConfigErrors;
  onChange: (rules: RuleRow[]) => void;
  idPrefix: string;
}) {
  const sum = ruleCountSum(rules);
  const items = Number.parseInt(itemCount, 10) || 0;
  const mismatch = rules.length > 0 && sum !== items;
  return (
    <div className="flex flex-col gap-1">
      <Details label="How pool rules work" openLabel="Hide explanation">
        <p className="text-sm text-ink-2">
          Each rule draws that many published questions matching its subject, topic and difficulty. Without rules, the exam
          draws from its subject (or the whole bank). Subject weighting is expressed through rule counts.
        </p>
      </Details>
      {rules.length ? (
        <ul className="divide-y divide-line">
          {rules.map((r, i) => (
            <RuleEditor
              key={r.key}
              idPrefix={idPrefix}
              rule={r}
              index={i}
              error={errors[`pool_rules.${i}`]}
              onChange={(nr) => onChange(rules.map((x) => (x.key === r.key ? nr : x)))}
              onRemove={() => onChange(rules.filter((x) => x.key !== r.key))}
            />
          ))}
        </ul>
      ) : (
        <p className="py-2 text-sm text-ink-3">No pool rules.</p>
      )}
      {errors.pool_rules ? <p className="text-xs font-semibold text-danger">{errors.pool_rules}</p> : null}
      <div className="flex flex-wrap items-center gap-3 pt-1">
        <Button variant="secondary" onClick={() => onChange([...rules, newRule()])} disabled={rules.length >= 50}>
          <Plus aria-hidden /> Add rule
        </Button>
        {rules.length ? (
          <p className="tnum text-sm" aria-live="polite">
            {mismatch ? (
              <span className="inline-flex items-center gap-1.5 font-semibold text-warning">
                <AlertTriangle aria-hidden className="size-4" />
                Rules add up to {sum} questions; the item count is {items}.
              </span>
            ) : (
              <span className="text-ink-2">Rules add up to {sum} questions, matching the item count.</span>
            )}
          </p>
        ) : null}
      </div>
    </div>
  );
}

/** ConfigForm: settings shared by the Exam Builder (C10) and Exam Settings (C11). */
export function ConfigFields({
  mode,
  values,
  errors,
  onChange,
  idPrefix = "cfg",
}: {
  mode: ExamMode;
  values: ConfigValues;
  errors: ConfigErrors;
  onChange: (v: ConfigValues) => void;
  idPrefix?: string;
}) {
  const set = <K extends keyof ConfigValues>(k: K, v: ConfigValues[K]) => onChange({ ...values, [k]: v });
  const timed = isTimed(mode);
  const id = (s: string) => `${idPrefix}-${s}`;
  const advancedError = Boolean(errors.feedback_policy || errors.attempt_limit || errors.attempt_period);
  return (
    <div className="flex flex-col gap-6">
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-base font-bold">Timing and length</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            id={id("duration")}
            label="Duration (minutes)"
            optional={!timed}
            hint={timed ? "Required for this mode. 1 to 720 minutes." : "Leave empty for an untimed exam."}
            error={errors.duration_min}
          >
            {(p) => <TextInput {...p} inputMode="numeric" value={values.duration_min} onChange={(e) => set("duration_min", e.target.value)} />}
          </Field>
          <Field id={id("items")} label="Item count" hint="1 to 500 questions per attempt." error={errors.item_count}>
            {(p) => <TextInput {...p} inputMode="numeric" value={values.item_count} onChange={(e) => set("item_count", e.target.value)} />}
          </Field>
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-base font-bold">Scoring</legend>
        <p className="text-sm text-ink-2">{PRC_RULE_NOTE}</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            id={id("passing")}
            label="Passing score (%)"
            optional={!timed}
            hint={timed ? "Default 75." : "Practice and Review have no pass mark by default."}
            error={errors.passing_score}
          >
            {(p) => <TextInput {...p} inputMode="numeric" value={values.passing_score} onChange={(e) => set("passing_score", e.target.value)} />}
          </Field>
          <Field id={id("floor")} label="Part floor (%)" hint="Default 50. Parts below it are flagged." error={errors.part_floor}>
            {(p) => <TextInput {...p} inputMode="numeric" value={values.part_floor} onChange={(e) => set("part_floor", e.target.value)} />}
          </Field>
        </div>
      </fieldset>

      {/* Delivery and attempt limits are set once and rarely revisited: one tap away, opened when they hold an error. */}
      <Details
        key={advancedError ? "more-error" : "more"}
        defaultOpen={advancedError}
        label="Delivery and attempt limit"
        openLabel="Hide delivery and attempt limit"
      >
        <div className="flex flex-col gap-6 pt-2">
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-base font-bold">Delivery</legend>
            <div className="flex flex-col divide-y divide-line">
              <ToggleRow id={id("rq")} label="Randomize question order" checked={values.randomize_questions} onChange={(v) => set("randomize_questions", v)} />
              <ToggleRow id={id("rc")} label="Randomize choice order" checked={values.randomize_choices} onChange={(v) => set("randomize_choices", v)} />
              <ToggleRow
                id={id("hints")}
                label="Hints"
                hint={mode === "practice" ? "Learners can reveal a question's hint." : "Usually Practice only."}
                checked={values.hints_enabled}
                onChange={(v) => set("hints_enabled", v)}
              />
            </div>
            <Field id={id("feedback")} label="Feedback policy" hint="When learners see the correct answers." error={errors.feedback_policy} className="max-w-sm pt-2">
              {(p) => (
                <NativeSelect {...p} value={values.feedback_policy} onChange={(e) => set("feedback_policy", e.target.value as FeedbackPolicy)}>
                  {(Object.keys(FEEDBACK_LABEL) as FeedbackPolicy[]).map((f) => (
                    <option key={f} value={f}>
                      {FEEDBACK_LABEL[f]}
                    </option>
                  ))}
                </NativeSelect>
              )}
            </Field>
          </fieldset>

          <fieldset className="flex flex-col gap-3">
            <legend className="mb-2 text-base font-bold">Attempt limit</legend>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id={id("limit")} label="Attempts allowed" optional hint="Leave both empty for unlimited." error={errors.attempt_limit}>
                {(p) => <TextInput {...p} inputMode="numeric" value={values.attempt_limit} onChange={(e) => set("attempt_limit", e.target.value)} />}
              </Field>
              <Field id={id("period")} label="Period" optional error={errors.attempt_period}>
                {(p) => (
                  <NativeSelect {...p} value={values.attempt_period} onChange={(e) => set("attempt_period", e.target.value as ConfigValues["attempt_period"])}>
                    <option value="">No limit</option>
                    {(Object.keys(ATTEMPT_PERIOD_LABEL) as (keyof typeof ATTEMPT_PERIOD_LABEL)[]).map((k) => (
                      <option key={k} value={k}>
                        {ATTEMPT_PERIOD_LABEL[k]}
                      </option>
                    ))}
                  </NativeSelect>
                )}
              </Field>
            </div>
          </fieldset>
        </div>
      </Details>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-base font-bold">Question pool</legend>
        <PoolRulesEditor
          idPrefix={idPrefix}
          rules={values.pool_rules}
          itemCount={values.item_count}
          errors={errors}
          onChange={(r) => set("pool_rules", r)}
        />
      </fieldset>
    </div>
  );
}
