"use client";

import { useState } from "react";
import { z } from "zod";
import { ACCOUNT, ACTIONS, REASONS } from "@/shared/content";
import { useOnline } from "@/shared/lib/connectivity";
import { Button } from "@/shared/ui/button";
import { Field, FormError } from "@/shared/ui/field";
import { PasswordInput } from "@/shared/ui/password-input";
import { SuccessNote } from "@/shared/ui/states";
import { useChangePassword } from "../api/session";
import { apiFormError, zodFieldErrors, type FieldErrors } from "./form-helpers";
import { OfflineNote } from "./offline-note";
import { PASSWORD_MIN, newPasswordField, passwordsMatch } from "./password-schema";

const match = passwordsMatch("new_password", "confirm");
const schema = z
  .object({
    current_password: z.string().min(1, ACCOUNT.enterCurrentPassword),
    new_password: newPasswordField,
    confirm: z.string(),
  })
  .refine(match.check, match.params)
  .refine((v) => !v.current_password || v.current_password !== v.new_password, {
    message: ACCOUNT.sameAsCurrent,
    path: ["new_password"],
  });

const EMPTY = { current_password: "", new_password: "", confirm: "" };

/**
 * Change your own password (learner Settings and the admin My Account page). POST /me/password;
 * 422 field errors land on their fields. On success the fields clear and a status line confirms.
 */
export function ChangePasswordForm({ idPrefix = "pw" }: { idPrefix?: string }) {
  const online = useOnline();
  const change = useChangePassword();
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const offlineId = `${idPrefix}-offline`;

  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setDone(false);
    setValues((v) => ({ ...v, [k]: e.target.value }));
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setDone(false);
    const parsed = schema.safeParse(values);
    if (!parsed.success) return setErrors(zodFieldErrors(parsed.error));
    setErrors({});
    const { current_password, new_password } = parsed.data;
    change.mutate(
      { current_password, new_password },
      {
        onSuccess: () => {
          setValues(EMPTY);
          setDone(true);
        },
        onError: (err) => {
          const { form, fields } = apiFormError(err);
          setErrors(fields);
          setFormError(form);
        },
      },
    );
  };

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4">
      <p className="text-sm text-ink-2">{ACCOUNT.changePasswordNote}</p>
      <FormError message={formError} />
      <Field id={`${idPrefix}-current`} label={ACCOUNT.currentPassword} error={errors.current_password}>
        {(p) => <PasswordInput {...p} autoComplete="current-password" value={values.current_password} onChange={set("current_password")} />}
      </Field>
      <Field
        id={`${idPrefix}-new`}
        label={ACCOUNT.newPassword}
        hint={ACCOUNT.passwordHint(PASSWORD_MIN)}
        error={errors.new_password}
      >
        {(p) => <PasswordInput {...p} autoComplete="new-password" value={values.new_password} onChange={set("new_password")} />}
      </Field>
      <Field id={`${idPrefix}-confirm`} label={ACCOUNT.confirmNewPassword} error={errors.confirm}>
        {(p) => <PasswordInput {...p} autoComplete="new-password" value={values.confirm} onChange={set("confirm")} />}
      </Field>
      {!online ? <OfflineNote id={offlineId}>{REASONS.needsConnection}</OfflineNote> : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="primary" loading={change.isPending} disabledReasonId={!online ? offlineId : undefined}>
          {ACTIONS.changePassword}
        </Button>
        <SuccessNote>{done ? ACCOUNT.passwordChanged : null}</SuccessNote>
      </div>
    </form>
  );
}
