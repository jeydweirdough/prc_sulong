"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ACTIONS, MESSAGES, REASONS } from "@/shared/content";
import { useOnline } from "@/shared/lib/connectivity";
import { Button } from "@/shared/ui/button";
import { FormError } from "@/shared/ui/field";
import { apiFormError, zodFieldErrors, type FieldErrors } from "@/features/auth/components/form-helpers";
import { OfflineNote } from "@/features/auth/components/offline-note";
import { useSpecializations, useUpdateProfile } from "../api/profile";
import { TrackFields, trackSchema, type TrackValues } from "./track-fields";

/** A07 Learner Setup: track, optional target date and daily goal size. First save sets setup_completed. */
export function LearnerSetup() {
  const router = useRouter();
  const online = useOnline();
  const specs = useSpecializations();
  const update = useUpdateProfile();
  const [values, setValues] = useState<TrackValues>({
    level: null,
    specialization_id: "",
    target_exam_date: "",
    daily_goal_size: "standard",
  });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const parsed = trackSchema.safeParse(values);
    if (!parsed.success) return setErrors(zodFieldErrors(parsed.error));
    setErrors({});
    update.mutate(
      {
        level: parsed.data.level,
        specialization_id: parsed.data.specialization_id || null,
        target_exam_date: parsed.data.target_exam_date || null,
        daily_goal_size: parsed.data.daily_goal_size,
        leaderboard_opt_in: false,
      },
      {
        onSuccess: () => router.replace("/home"),
        onError: (err) => {
          const { form, fields } = apiFormError(err);
          setErrors(fields);
          setFormError(form);
        },
      },
    );
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-3xl leading-tight font-bold tracking-[-0.018em]">Learner Setup</h1>
        <p className="text-ink-2">{MESSAGES.onboarding}</p>
        <p className="text-sm text-ink-2">Everything in Sulong follows your track. You can change it later in Settings.</p>
      </div>
      <form noValidate onSubmit={submit} className="flex flex-col gap-5 border border-line bg-surface p-5">
        <FormError message={formError} />
        <TrackFields
          values={values}
          onChange={(p) =>
            setValues((v) => ({ ...v, ...p, ...(p.level && p.level !== v.level ? { specialization_id: "" } : {}) }))
          }
          errors={errors}
          specializations={specs.data}
          specsPending={specs.isPending}
          specsError={specs.error}
          onRetrySpecs={() => void specs.refetch()}
        />
        {!online ? <OfflineNote id="setup-offline">{REASONS.needsConnection}</OfflineNote> : null}
        <Button type="submit" variant="primary" size="lg" loading={update.isPending} disabledReasonId={!online ? "setup-offline" : undefined}>
          {ACTIONS.continue}
        </Button>
      </form>
    </div>
  );
}
