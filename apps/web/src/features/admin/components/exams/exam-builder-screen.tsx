"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import type { AdminExamDetail, CreateExamBody, ExamMode } from "@sulong/contracts";
import { useAdminMutation } from "@/features/admin/api/admin";
import { AdminPage, MutationFeedback, fieldErrors } from "@/features/admin/components/common";
import { useUnsavedChanges } from "@/features/admin/hooks/use-unsaved-changes";
import { qk } from "@/shared/lib/query";
import { Button } from "@/shared/ui/button";
import { Section, SectionHeader } from "@/shared/ui/section";
import { ADMIN_TERMS } from "@/shared/content";
import { ConfigFields } from "./config-form";
import { buildConfig, defaultConfig, defaultPolicy, isTimed, serverConfigErrors, type ConfigValues } from "./exam-model";
import { ExamDetailsFields, detailsBody, validateDetails, type DetailsValues } from "./exam-details-fields";

/** C10 Exam Builder: mode, details, question pool rules and the first configuration. */
export function ExamBuilderScreen() {
  const router = useRouter();
  const [details, setDetails] = React.useState<DetailsValues>({ mode: "practice", title: "", description: "", subject_id: "", sort_order: "" });
  const [config, setConfig] = React.useState<ConfigValues>(() => defaultConfig("practice"));
  const [dirty, setDirty] = React.useState(false);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  useUnsavedChanges(dirty);

  const create = useAdminMutation<CreateExamBody, AdminExamDetail>("post", "/admin/exams", [["admin", "exams"], qk.admin.overview], {
    onSuccess: (res) => {
      setDirty(false);
      router.replace(`/admin/exams/${res.exam.id}`);
    },
  });

  const changeDetails = (v: DetailsValues) => {
    if (v.mode !== details.mode) {
      // Mode-dependent defaults follow the API; length and pool rules are kept.
      const d = defaultConfig(v.mode as ExamMode);
      setConfig((c) => ({
        ...c,
        duration_min: isTimed(v.mode) ? c.duration_min || d.duration_min : c.duration_min,
        passing_score: isTimed(v.mode) ? c.passing_score || "75" : c.passing_score,
        feedback_policy: defaultPolicy(v.mode),
        hints_enabled: d.hints_enabled,
      }));
    }
    setDetails(v);
    setDirty(true);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const dErr = validateDetails(details);
    const { body, errors: cErr } = buildConfig(config, details.mode);
    const all = { ...dErr, ...cErr };
    setErrors(all);
    if (Object.keys(all).length || !body) {
      requestAnimationFrame(() => document.querySelector<HTMLElement>("[aria-invalid='true']")?.focus());
      return;
    }
    create.mutate({ ...detailsBody(details), mode: details.mode, config: body });
  };

  const serverErr = { ...fieldErrors(create.error) };
  const shownErrors = { ...errors, ...serverConfigErrors(serverErr) };

  return (
    <AdminPage
      title={ADMIN_TERMS.examBuilder}
      description="Choose the mode, describe the exam and define its question pool. You can publish it from Exam Settings."
      width="narrow"
    >
      <form onSubmit={submit} noValidate className="flex flex-col gap-5">
        <Section aria-labelledby="eb-details">
          <SectionHeader id="eb-details" title="Details" />
          <ExamDetailsFields values={details} errors={shownErrors} onChange={changeDetails} modeEditable />
        </Section>
        <Section aria-labelledby="eb-settings">
          <SectionHeader id="eb-settings" title="Settings" meta="Saved as configuration version 1" />
          <ConfigFields
            mode={details.mode}
            values={config}
            errors={shownErrors}
            onChange={(v) => {
              setConfig(v);
              setDirty(true);
            }}
            idPrefix="eb"
          />
        </Section>
        <div className="flex flex-col gap-2">
          {Object.keys(errors).length ? (
            <p role="alert" className="text-sm font-semibold text-danger">
              Fix the highlighted fields to create the exam.
            </p>
          ) : null}
          <MutationFeedback status={create.status} error={create.error} success="Exam created. Opening Exam Settings…" />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="primary" loading={create.isPending}>
              Create exam as Draft
            </Button>
          </div>
        </div>
      </form>
    </AdminPage>
  );
}
