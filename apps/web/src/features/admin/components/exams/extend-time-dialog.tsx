"use client";

import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import type { AdminAttempt, ExtendAttemptBody, ExtendAttemptResult } from "@sulong/contracts";
import { errorText, fieldErrors } from "@/features/admin/components/common";
import { api, isApiError } from "@/shared/lib/api";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/shared/ui/dialog";
import { Field, FormError, TextArea, TextInput } from "@/shared/ui/field";

/** Mirrors the API: 1..120 minutes and a required reason of 1..500 characters. */
export const extendSchema = z.object({
  minutes: z.number({ error: "Enter minutes from 1 to 120." }).int("Use whole minutes.").min(1, "Enter minutes from 1 to 120.").max(120, "Enter minutes from 1 to 120."),
  reason: z.string().trim().min(1, "Give a reason. It is stored in the audit log.").max(500, "Keep the reason to 500 characters."),
});

const timeFmt = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Manila", hour: "numeric", minute: "2-digit" });

/** 409 means the attempt can no longer be extended: it ended, or it is untimed. */
function conflictText(e: unknown): string | null {
  if (!isApiError(e) || e.status !== 409) return null;
  if (e.code === "attempt_closed") return "This attempt has already ended, so its time cannot be extended.";
  return e.message || "This attempt cannot be extended (it may be untimed or already finished).";
}

/**
 * Extend Time for one live timed attempt. Two steps in one dialog: enter minutes and a
 * reason, then confirm. The new deadline comes from the server's response.
 */
export function ExtendTimeDialog({
  attempt,
  open,
  onOpenChange,
  onDone,
}: {
  attempt: AdminAttempt | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDone: (res: ExtendAttemptResult, a: AdminAttempt, minutes: number) => void;
}) {
  const qc = useQueryClient();
  const [step, setStep] = React.useState<"form" | "confirm">("form");
  const [minutes, setMinutes] = React.useState("10");
  const [reason, setReason] = React.useState("");
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const extend = useMutation({
    mutationFn: (v: { id: string; body: ExtendAttemptBody }) => api.post<ExtendAttemptResult>(`/admin/attempts/${v.id}/extend`, v.body),
    onSuccess: async () => {
      await Promise.all([qc.invalidateQueries({ queryKey: ["admin", "attempts"] }), qc.invalidateQueries({ queryKey: ["admin", "audit-logs"] })]);
    },
  });

  // State resets because the parent mounts a fresh dialog (keyed by attempt) each time.
  if (!attempt) return null;
  const parsed = extendSchema.safeParse({ minutes: minutes.trim() === "" ? NaN : Number(minutes), reason });
  const server = fieldErrors(extend.error);
  const conflict = conflictText(extend.error);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogTitle>Extend Time</DialogTitle>
        <DialogDescription>
          {attempt.user.display_name} · {attempt.exam_title}
          {attempt.deadline_at ? ` · ends ${timeFmt.format(new Date(attempt.deadline_at))}` : ""}
        </DialogDescription>
        {step === "form" ? (
          <form
            noValidate
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (!parsed.success) {
                const out: Record<string, string> = {};
                for (const i of parsed.error.issues) out[String(i.path[0])] ??= i.message;
                setErrors(out);
                return;
              }
              setErrors({});
              setStep("confirm");
            }}
          >
            <Field id="ext-minutes" label="Minutes to add" hint="1 to 120." error={errors.minutes ?? server.minutes}>
              {(p) => <TextInput {...p} type="number" inputMode="numeric" min={1} max={120} step={1} value={minutes} onChange={(e) => setMinutes(e.target.value)} className="max-w-40" />}
            </Field>
            <Field id="ext-reason" label="Reason" hint="Required. Stored in the audit log, e.g. a documented power outage." error={errors.reason ?? server.reason}>
              {(p) => <TextArea {...p} rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />}
            </Field>
            <DialogFooter>
              <Button variant="secondary" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary">
                Review
              </Button>
            </DialogFooter>
          </form>
        ) : (
          <div className="flex flex-col gap-3">
            <p className="text-sm">
              Add <strong className="tnum">{parsed.success ? parsed.data.minutes : minutes} minutes</strong> to this attempt? The learner sees the new deadline on their next
              update, and the change is written to the audit log with your reason.
            </p>
            <blockquote className="border border-line bg-surface-2 px-3 py-2 text-sm text-ink-2">{reason.trim()}</blockquote>
            {conflict ? <FormError message={conflict} /> : extend.isError ? <FormError message={errorText(extend.error)} /> : null}
            <DialogFooter>
              <Button variant="secondary" onClick={() => (extend.reset(), setStep("form"))} disabled={extend.isPending}>
                Back
              </Button>
              {conflict ? (
                <Button variant="primary" onClick={() => onOpenChange(false)}>
                  Close
                </Button>
              ) : (
                <Button
                  variant="primary"
                  loading={extend.isPending}
                  onClick={() => {
                    if (!parsed.success) return;
                    const body = { minutes: parsed.data.minutes, reason: parsed.data.reason };
                    extend.mutate(
                      { id: attempt.id, body },
                      {
                        onSuccess: (res) => {
                          onDone(res, attempt, body.minutes);
                          onOpenChange(false);
                        },
                        onError: (e) => {
                          if (Object.keys(fieldErrors(e)).length) setStep("form");
                        },
                      },
                    );
                  }}
                >
                  Extend by {parsed.success ? parsed.data.minutes : minutes} minutes
                </Button>
              )}
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
