"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Archive, BarChart3, Send, Trash2 } from "lucide-react";
import type { AdminExamDetail, ExamConfigBody, UpdateExamBody } from "@sulong/contracts";
import { useAdminMutation, useAdminQuery } from "@/features/admin/api/admin";
import { AdminPage, ConfirmDialog, ContentStatusTag, MutationFeedback, TableFrame, fieldErrors, thead } from "@/features/admin/components/common";
import { useUnsavedChanges } from "@/features/admin/hooks/use-unsaved-changes";
import { qk } from "@/shared/lib/query";
import { durationLong, longDate, clockTime, num } from "@/shared/lib/format";
import { Button } from "@/shared/ui/button";
import { CollapsibleSection, MoreActions } from "@/shared/ui/disclosure";
import { Section, SectionHeader } from "@/shared/ui/section";
import { SkeletonRows } from "@/shared/ui/skeleton";
import { ErrorState } from "@/shared/ui/states";
import { StatusTag } from "@/shared/ui/status-tag";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";
import { ADMIN_FEEDBACK, ADMIN_TERMS, FEEDBACK_LABEL, MODE_LABEL } from "@/shared/content";
import { ConfigFields } from "./config-form";
import { buildConfig, configToValues, defaultConfig, narrowExamDetail, serverConfigErrors, type ConfigValues } from "./exam-model";
import { ExamDetailsFields, detailsBody, validateDetails, type DetailsValues } from "./exam-details-fields";

/** C11 Exam Settings: details, versioned configuration, version list, publish and archive. */
export function ExamSettingsScreen({ examId }: { examId: string }) {
  const q = useAdminQuery<AdminExamDetail>(qk.admin.exam(examId), `/admin/exams/${examId}`);
  if (q.isPending) {
    return (
      <AdminPage title={ADMIN_TERMS.examSettings}>
        <Section busy>
          <SkeletonRows rows={6} />
        </Section>
      </AdminPage>
    );
  }
  if (q.isError || !q.data) {
    return (
      <AdminPage title={ADMIN_TERMS.examSettings}>
        <ErrorState message={ADMIN_FEEDBACK.loadFailed("this exam")} error={q.error} onRetry={() => q.refetch()} retrying={q.isRefetching} />
      </AdminPage>
    );
  }
  return <ExamSettings detail={narrowExamDetail(q.data)} />;
}

function ExamSettings({ detail }: { detail: ReturnType<typeof narrowExamDetail> }) {
  const { exam, configs } = detail;
  const current = configs[0];
  const router = useRouter();
  const invalidate = [qk.admin.exam(exam.id), ["admin", "exams", "list"], qk.admin.overview];

  // ---- details form
  const initialDetails = React.useMemo<DetailsValues>(
    () => ({
      mode: exam.mode,
      title: exam.title,
      description: exam.description,
      subject_id: exam.subject_id ?? "",
      sort_order: String(exam.sort_order),
    }),
    [exam],
  );
  const [details, setDetails] = React.useState(initialDetails);
  const [detailsErr, setDetailsErr] = React.useState<Record<string, string>>({});
  const detailsDirty = JSON.stringify(details) !== JSON.stringify(initialDetails);
  const saveDetails = useAdminMutation<UpdateExamBody, AdminExamDetail>("put", `/admin/exams/${exam.id}`, invalidate);

  // ---- config form
  const initialConfig = React.useMemo<ConfigValues>(() => (current ? configToValues(current) : defaultConfig(exam.mode)), [current, exam.mode]);
  const [config, setConfig] = React.useState(initialConfig);
  const [configErr, setConfigErr] = React.useState<Record<string, string>>({});
  const [configDirty, setConfigDirty] = React.useState(false);
  const saveConfig = useAdminMutation<ExamConfigBody, AdminExamDetail>("put", `/admin/exams/${exam.id}/config`, invalidate, {
    onSuccess: () => setConfigDirty(false),
  });

  useUnsavedChanges(detailsDirty || configDirty);

  // ---- lifecycle
  const publish = useAdminMutation<void, AdminExamDetail>("post", `/admin/exams/${exam.id}/publish`, invalidate);
  const archive = useAdminMutation<void, AdminExamDetail>("post", `/admin/exams/${exam.id}/archive`, invalidate, {
    onSuccess: () => setArchiveOpen(false),
  });
  const remove = useAdminMutation<void, void>("del", `/admin/exams/${exam.id}`, [["admin", "exams", "list"]], {
    onSuccess: () => router.replace("/admin/exams"),
  });
  const [archiveOpen, setArchiveOpen] = React.useState(false);
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const lastAction = publish.status !== "idle" ? publish : archive.status === "success" ? archive : null;

  // Bumped when Details fails validation: remounts the collapsed card open so the errors show.
  const [detailsReveal, setDetailsReveal] = React.useState(0);

  const submitDetails = (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateDetails(details);
    setDetailsErr(err);
    if (Object.keys(err).length) return setDetailsReveal((n) => n + 1);
    saveDetails.mutate(detailsBody(details));
  };

  const submitConfig = (e: React.FormEvent) => {
    e.preventDefault();
    const { body, errors } = buildConfig(config, exam.mode);
    setConfigErr(errors);
    if (!body) {
      requestAnimationFrame(() => document.querySelector<HTMLElement>("#exam-config [aria-invalid='true']")?.focus());
      return;
    }
    saveConfig.mutate(body);
  };

  return (
    <AdminPage
      title={exam.title}
      description={
        <span className="inline-flex flex-wrap items-center gap-2">
          <ContentStatusTag status={exam.status} />
          <span>{MODE_LABEL[exam.mode]}</span>
          <span aria-hidden>·</span>
          <span>{current ? `Configuration version ${current.version}` : "No configuration yet"}</span>
          <span aria-hidden>·</span>
          <span>{num(exam.attempt_count)} attempts</span>
        </span>
      }
      actions={
        <>
          <Button asChild variant="secondary">
            <Link href={`/admin/exams/${exam.id}/results`}>
              <BarChart3 aria-hidden /> {ADMIN_TERMS.examResults}
            </Link>
          </Button>
          {exam.status !== "published" ? (
            <Button variant="primary" loading={publish.isPending} onClick={() => publish.mutate()}>
              {!publish.isPending ? <Send aria-hidden /> : null} Publish
            </Button>
          ) : null}
          <MoreActions
            label="More exam actions"
            actions={[
              ...(exam.status !== "archived" ? [{ label: "Archive", icon: Archive, onSelect: () => (archive.reset(), setArchiveOpen(true)) }] : []),
              ...(exam.attempt_count === 0
                ? [{ label: "Delete exam", icon: Trash2, tone: "danger" as const, separated: true, onSelect: () => (remove.reset(), setDeleteOpen(true)) }]
                : []),
            ]}
          />
        </>
      }
    >
      {lastAction ? (
        <MutationFeedback
          status={lastAction.status}
          error={lastAction.error}
          success={lastAction === publish ? "Published. Learners can now find this exam in Exam Selection." : ADMIN_FEEDBACK.archived}
        />
      ) : null}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-5">
          <CollapsibleSection
            key={`details-${detailsReveal}`}
            title="Details"
            defaultOpen={detailsReveal > 0 || saveDetails.isError}
            summary={[exam.subject_name ?? "Any subject", exam.description ? exam.description : "No description"].join(" · ")}
          >
            <form onSubmit={submitDetails} noValidate className="flex flex-col gap-4">
              <ExamDetailsFields
                values={details}
                errors={{ ...detailsErr, ...fieldErrors(saveDetails.error) }}
                onChange={(v) => (setDetails(v), saveDetails.reset())}
                modeEditable={false}
              />
              <div className="flex flex-wrap items-center gap-3">
                <Button type="submit" variant="secondary" loading={saveDetails.isPending} disabled={!detailsDirty && !saveDetails.isError}>
                  Save details
                </Button>
                <MutationFeedback status={saveDetails.status} error={saveDetails.error} success={ADMIN_FEEDBACK.saved} />
              </div>
            </form>
          </CollapsibleSection>

          <Section aria-labelledby="es-config" id="exam-config">
            <form onSubmit={submitConfig} noValidate className="flex flex-col gap-4">
              <SectionHeader id="es-config" title="Settings" meta="Saving creates a new configuration version. Past attempts keep theirs." />
              <ConfigFields
                mode={exam.mode}
                values={config}
                errors={{ ...configErr, ...serverConfigErrors(fieldErrors(saveConfig.error)) }}
                onChange={(v) => {
                  setConfig(v);
                  setConfigDirty(true);
                  if (saveConfig.status !== "pending") saveConfig.reset();
                }}
                idPrefix="es"
              />
              <div className="flex flex-wrap items-center gap-3">
                <Button type="submit" variant="primary" loading={saveConfig.isPending}>
                  Save as version {(current?.version ?? 0) + 1}
                </Button>
                {configDirty ? (
                  <Button variant="ghost" onClick={() => (setConfig(initialConfig), setConfigDirty(false), setConfigErr({}))}>
                    Discard changes
                  </Button>
                ) : null}
                <MutationFeedback
                  status={saveConfig.status}
                  error={saveConfig.error}
                  success={saveConfig.data ? `Saved as configuration version ${saveConfig.data.configs[0]?.version}.` : ADMIN_FEEDBACK.saved}
                />
              </div>
            </form>
          </Section>
        </div>

        <CollapsibleSection
          className="self-start"
          title="Version history"
          meta={`${configs.length}`}
          rememberKey="admin.exam.versions"
          summary={current ? `Current: v${current.version}, saved ${longDate(current.created_at)}` : "No configuration yet"}
        >
          {configs.length === 0 ? (
            <p className="text-sm text-ink-2">No configuration yet. Save the settings to create version 1.</p>
          ) : (
            <TableFrame className="-mx-1">
              <Table>
                <TableCaption>Configuration versions, newest first</TableCaption>
                <TableHeader className={thead}>
                  <TableRow>
                    <TableHead scope="col">Version</TableHead>
                    <TableHead scope="col">Settings</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {configs.map((c, i) => (
                    <TableRow key={c.id}>
                      <TableHead scope="row" className="text-ink">
                        <span className="flex flex-col items-start gap-1">
                          <span className="font-bold">v{c.version}</span>
                          {i === 0 ? <StatusTag tone="primary" icon={null}>Current</StatusTag> : null}
                        </span>
                      </TableHead>
                      <TableCell className="text-xs text-ink-2">
                        <span className="block text-sm text-ink">
                          {longDate(c.created_at)}, {clockTime(c.created_at)}
                        </span>
                        {c.item_count} items · {durationLong(c.duration_seconds)} · pass {c.passing_score == null ? "none" : `${c.passing_score}%`} · floor {c.part_floor}%
                        <br />
                        {FEEDBACK_LABEL[c.feedback_policy]} · {c.pool_rules.length} pool {c.pool_rules.length === 1 ? "rule" : "rules"}
                        {c.attempt_limit ? ` · ${c.attempt_limit} per ${c.attempt_period}` : ""}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableFrame>
          )}
        </CollapsibleSection>
      </div>

      <ConfirmDialog
        open={archiveOpen}
        onOpenChange={setArchiveOpen}
        title="Archive this exam?"
        description="Learners will no longer see it in Exam Selection. Past attempts and results are kept. You can publish it again later."
        confirmLabel="Archive exam"
        pending={archive.isPending}
        error={archive.error}
        onConfirm={() => archive.mutate()}
      />
      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete this exam?"
        description="The exam and its configuration versions are removed permanently. This cannot be undone."
        confirmLabel="Delete exam"
        destructive
        pending={remove.isPending}
        error={remove.error}
        onConfirm={() => remove.mutate()}
      />
    </AdminPage>
  );
}
