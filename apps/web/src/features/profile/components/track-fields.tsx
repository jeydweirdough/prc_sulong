"use client";

import { z } from "zod";
import type { DailyGoalSize, ExamLevel, Specialization } from "@sulong/contracts";
import { GOAL_SIZE_DESCRIPTION, GOAL_SIZE_LABEL, LEVEL_LABEL } from "@/shared/content";
import { ChoiceCards, Field, NativeSelect, TextInput } from "@/shared/ui/field";
import { Skeleton } from "@/shared/ui/skeleton";
import { ErrorState } from "@/shared/ui/states";

export interface TrackValues {
  level: ExamLevel | null;
  specialization_id: string;
  target_exam_date: string;
  daily_goal_size: DailyGoalSize;
}

/** Elementary: specialization optional. Secondary: major required. Target date optional, not in the past. */
export const trackSchema = z
  .object({
    level: z.enum(["elementary", "secondary"], { message: "Choose your level." }).nullable(),
    specialization_id: z.string(),
    target_exam_date: z.string(),
    daily_goal_size: z.enum(["light", "standard", "intensive"]),
  })
  .superRefine((v, ctx) => {
    if (!v.level) ctx.addIssue({ code: "custom", path: ["level"], message: "Choose your level." });
    if (v.level === "secondary" && !v.specialization_id)
      ctx.addIssue({ code: "custom", path: ["specialization_id"], message: "Choose your major." });
    if (v.target_exam_date) {
      const today = new Date().toISOString().slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(v.target_exam_date))
        ctx.addIssue({ code: "custom", path: ["target_exam_date"], message: "Enter a valid date." });
      else if (v.target_exam_date < today)
        ctx.addIssue({ code: "custom", path: ["target_exam_date"], message: "Choose a date from today onward." });
    }
  });

export function TrackFields({
  values,
  onChange,
  errors,
  specializations,
  specsPending,
  specsError,
  onRetrySpecs,
}: {
  values: TrackValues;
  onChange: (patch: Partial<TrackValues>) => void;
  errors: Record<string, string>;
  specializations: Specialization[] | undefined;
  specsPending: boolean;
  specsError: unknown;
  onRetrySpecs: () => void;
}) {
  const secondary = values.level === "secondary";
  return (
    <>
      <ChoiceCards<ExamLevel>
        name="level"
        legend="Level"
        value={values.level}
        onChange={(level) => onChange({ level })}
        error={errors.level}
        options={[
          { value: "elementary", label: LEVEL_LABEL.elementary, description: "General and Professional Education, with an optional specialization." },
          { value: "secondary", label: LEVEL_LABEL.secondary, description: "General and Professional Education plus your major." },
        ]}
      />
      {values.level ? (
        specsPending ? (
          <div aria-busy="true" className="flex flex-col gap-1.5">
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="h-11 w-full" />
          </div>
        ) : specsError && !specializations ? (
          <ErrorState message="We couldn't load the list of majors." error={specsError} onRetry={onRetrySpecs} />
        ) : (
          <Field
            id="specialization_id"
            label={secondary ? "Major" : "Specialization"}
            optional={!secondary}
            hint={secondary ? "Your Mock Board Exams include this part." : "Leave empty to take General and Professional Education only."}
            error={errors.specialization_id}
          >
            {(p) => (
              <NativeSelect {...p} value={values.specialization_id} onChange={(e) => onChange({ specialization_id: e.target.value })}>
                <option value="">{secondary ? "Choose your major" : "No specialization"}</option>
                {(specializations ?? []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </NativeSelect>
            )}
          </Field>
        )
      ) : null}
      <Field id="target_exam_date" label="Target exam date" optional hint="Helps pace your Daily Goals." error={errors.target_exam_date}>
        {(p) => (
          <TextInput {...p} type="date" value={values.target_exam_date} onChange={(e) => onChange({ target_exam_date: e.target.value })} />
        )}
      </Field>
      <ChoiceCards<DailyGoalSize>
        name="daily_goal_size"
        legend="Daily goal"
        value={values.daily_goal_size}
        onChange={(daily_goal_size) => onChange({ daily_goal_size })}
        error={errors.daily_goal_size}
        options={(["light", "standard", "intensive"] as const).map((v) => ({
          value: v,
          label: GOAL_SIZE_LABEL[v],
          description: GOAL_SIZE_DESCRIPTION[v],
        }))}
      />
    </>
  );
}
