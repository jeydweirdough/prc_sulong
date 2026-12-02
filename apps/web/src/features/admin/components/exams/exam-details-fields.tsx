"use client";

import { z } from "zod";
import type { ExamMode } from "@sulong/contracts";
import { useSubjects } from "@/features/admin/api/admin";
import { Field, NativeSelect, TextArea, TextInput } from "@/shared/ui/field";
import { MODE_LABEL } from "@/shared/content";
import { MODES } from "./exam-model";

export interface DetailsValues {
  mode: ExamMode;
  title: string;
  description: string;
  subject_id: string;
  sort_order: string;
}

export function validateDetails(v: DetailsValues): Record<string, string> {
  const schema = z
    .object({
      title: z.string().trim().min(1, "Enter a title.").max(200, "Keep the title under 200 characters."),
      description: z.string().max(2000, "Keep the description under 2000 characters."),
      sort_order: z.union([z.literal(""), z.string().regex(/^-?\d+$/, "Use a whole number.")]),
      subject_id: z.string(),
      mode: z.enum(["practice", "challenge", "mock_board", "review"]),
    })
    .superRefine((d, ctx) => {
      if (d.mode === "mock_board" && !d.subject_id) {
        ctx.addIssue({ code: "custom", path: ["subject_id"], message: "A Mock Board Exam needs a subject (its part)." });
      }
    });
  const r = schema.safeParse(v);
  const out: Record<string, string> = {};
  if (!r.success) for (const i of r.error.issues) out[String(i.path[0])] ??= i.message;
  return out;
}

/** Title, description, subject and (when creating) mode. */
export function ExamDetailsFields({
  values,
  errors,
  onChange,
  modeEditable,
}: {
  values: DetailsValues;
  errors: Record<string, string>;
  onChange: (v: DetailsValues) => void;
  modeEditable: boolean;
}) {
  const subjects = useSubjects();
  const set = <K extends keyof DetailsValues>(k: K, val: DetailsValues[K]) => onChange({ ...values, [k]: val });
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {modeEditable ? (
        <Field id="exam-mode" label="Mode" hint="The mode cannot be changed after the exam is created." error={errors.mode}>
          {(p) => (
            <NativeSelect {...p} value={values.mode} onChange={(e) => set("mode", e.target.value as ExamMode)}>
              {MODES.map((m) => (
                <option key={m} value={m}>
                  {MODE_LABEL[m]}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
      ) : (
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold">Mode</span>
          <span className="flex min-h-11 items-center text-ink-2">{MODE_LABEL[values.mode]}</span>
        </div>
      )}
      <Field
        id="exam-subject"
        label="Subject"
        optional={values.mode !== "mock_board"}
        hint={values.mode === "mock_board" ? "The board exam part this exam covers. Required for Mock Board Exams." : "Choose No subject to draw from every subject (this clears a saved subject)."}
        error={errors.subject_id}
      >
        {(p) => (
          <NativeSelect {...p} value={values.subject_id} onChange={(e) => set("subject_id", e.target.value)}>
            <option value="" disabled={values.mode === "mock_board"}>No subject</option>
            {subjects.data?.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </NativeSelect>
        )}
      </Field>
      <Field id="exam-title" label="Title" error={errors.title} className="sm:col-span-2">
        {(p) => <TextInput {...p} value={values.title} onChange={(e) => set("title", e.target.value)} />}
      </Field>
      <Field id="exam-description" label="Description" optional error={errors.description} className="sm:col-span-2">
        {(p) => <TextArea {...p} rows={3} value={values.description} onChange={(e) => set("description", e.target.value)} />}
      </Field>
      <Field id="exam-sort" label="Sort order" optional hint="Lower numbers appear first in Exam Selection." error={errors.sort_order}>
        {(p) => <TextInput {...p} inputMode="numeric" value={values.sort_order} onChange={(e) => set("sort_order", e.target.value)} />}
      </Field>
    </div>
  );
}

export function detailsBody(v: DetailsValues) {
  return {
    title: v.title.trim(),
    description: v.description,
    subject_id: v.subject_id || null,
    sort_order: v.sort_order === "" ? null : Number(v.sort_order),
  };
}
