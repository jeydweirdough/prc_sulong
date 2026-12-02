"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { z } from "zod";
import { ACTIONS, REASONS } from "@/shared/content";
import { useOnline } from "@/shared/lib/connectivity";
import { Button, buttonVariants } from "@/shared/ui/button";
import { Field, FormError, TextInput } from "@/shared/ui/field";
import { useForgotPassword, useResetPassword } from "../api/session";
import { apiFormError, zodFieldErrors, type FieldErrors } from "./form-helpers";
import { OfflineNote } from "./offline-note";
import { SimpleScreen, SuccessScreen } from "./auth-screen";
import { Resubmit, useCooldown } from "./resubmit";
import { PASSWORD_MIN } from "./sign-up-form";

const emailSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Enter your email.")
    .email("Enter a valid email."),
});

/** A05 Forgot Password. Always shows the same confirmation so it never reveals whether an account exists. */
export function ForgotPasswordForm() {
  const online = useOnline();
  const forgot = useForgotPassword();
  const [email, setEmail] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const cooldown = useCooldown();

  const send = (value: string, after?: () => void) =>
    forgot.mutate(
      { email: value },
      {
        onSuccess: () => {
          setSent(true);
          after?.();
        },
        onError: (err) => {
          const { form, fields } = apiFormError(err);
          // Only transport problems are shown; anything else still reads as sent.
          if (
            form &&
            (Object.keys(fields).length || /connection|attempts/i.test(form))
          ) {
            setErrors(fields);
            setFormError(form);
          } else {
            setSent(true);
            after?.();
          }
        },
      },
    );

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const parsed = emailSchema.safeParse({ email });
    if (!parsed.success) return setErrors(zodFieldErrors(parsed.error));
    setErrors({});
    send(parsed.data.email);
  };

  if (sent) {
    return (
      <SuccessScreen
        body="If an account uses that email, a reset link is on its way. Use it today; it expires soon."
        action={
          <Link
            href="/sign-in"
            className={buttonVariants({
              variant: "primary",
              size: "lg",
              className: "w-full",
            })}
          >
            Back to {ACTIONS.signIn}
          </Link>
        }
      >
        <Resubmit
          id="forgot-resubmit"
          pending={forgot.isPending}
          online={online}
          cooldown={cooldown.left}
          error={formError}
          onResubmit={() => {
            setFormError(null);
            send(email.trim(), cooldown.start);
          }}
        />
      </SuccessScreen>
    );
  }

  return (
    <SimpleScreen
      title="Forgot Password"
      subtitle="Enter the email you signed up with. We'll send you a link to choose a new password."
      back={{ href: "/sign-in", label: `Back to ${ACTIONS.signIn}` }}
    >
      <form noValidate onSubmit={submit} className="flex flex-1 flex-col gap-4">
        <FormError message={formError} />
        <Field id="email" label="Email" error={errors.email}>
          {(p) => (
            <TextInput
              {...p}
              type="email"
              autoComplete="email"
              inputMode="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          )}
        </Field>
        <p className="text-sm text-ink-3">
          Remembered it?{" "}
          <Link
            href="/sign-in"
            className="inline-flex min-h-11 items-center font-semibold text-primary hover:underline hover:underline-offset-4"
          >
            {ACTIONS.signIn}
          </Link>
        </p>
        {!online ? (
          <OfflineNote id="forgot-offline">
            {REASONS.needsConnection}
          </OfflineNote>
        ) : null}
        <Button
          type="submit"
          variant="primary"
          size="lg"
          className="mt-auto w-full"
          loading={forgot.isPending}
          disabledReasonId={!online ? "forgot-offline" : undefined}
        >
          Send Link
        </Button>
      </form>
    </SimpleScreen>
  );
}

const resetSchema = z
  .object({
    password: z
      .string()
      .min(PASSWORD_MIN, `Use at least ${PASSWORD_MIN} characters.`),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, {
    message: "Passwords don't match.",
    path: ["confirm"],
  });

/** Reset page reached from the emailed link (?token=). Signs out every session on success. */
export function ResetPasswordForm() {
  const token = useSearchParams().get("token") ?? "";
  const online = useOnline();
  const reset = useResetPassword();
  const [values, setValues] = useState({ password: "", confirm: "" });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const parsed = resetSchema.safeParse(values);
    if (!parsed.success) return setErrors(zodFieldErrors(parsed.error));
    setErrors({});
    reset.mutate(
      { token, password: parsed.data.password },
      {
        onSuccess: () => setDone(true),
        onError: (err) => {
          const { form, fields } = apiFormError(err, {
            generic:
              "This reset link has expired or was already used. Request a new one.",
          });
          setErrors(fields);
          setFormError(form);
        },
      },
    );
  };

  if (done) {
    return (
      <SuccessScreen
        body="Your password has been changed. Sign in with your new password."
        action={
          <Link
            href="/sign-in"
            className={buttonVariants({
              variant: "primary",
              size: "lg",
              className: "w-full",
            })}
          >
            {ACTIONS.signIn}
          </Link>
        }
      />
    );
  }

  if (!token) {
    return (
      <SimpleScreen
        title="Change New Password"
        subtitle="This page needs the link from your email."
        back={{ href: "/sign-in", label: `Back to ${ACTIONS.signIn}` }}
      >
        <p className="text-ink-2">
          Open the link from your email, or request a new one.
        </p>
        <Link
          href="/forgot-password"
          className={buttonVariants({
            variant: "primary",
            size: "lg",
            className: "mt-auto w-full",
          })}
        >
          Request Link
        </Link>
      </SimpleScreen>
    );
  }

  return (
    <SimpleScreen
      title="Change New Password"
      subtitle="Enter a new password below. You'll be signed out on other devices."
      back={{ href: "/sign-in", label: `Back to ${ACTIONS.signIn}` }}
    >
      <form noValidate onSubmit={submit} className="flex flex-1 flex-col gap-4">
        <FormError message={formError} />
        <Field
          id="password"
          label="New password"
          hint={`At least ${PASSWORD_MIN} characters.`}
          error={errors.password}
        >
          {(p) => (
            <TextInput
              {...p}
              type="password"
              autoComplete="new-password"
              value={values.password}
              onChange={(e) =>
                setValues((v) => ({ ...v, password: e.target.value }))
              }
            />
          )}
        </Field>
        <Field id="confirm" label="Confirm password" error={errors.confirm}>
          {(p) => (
            <TextInput
              {...p}
              type="password"
              autoComplete="new-password"
              value={values.confirm}
              onChange={(e) =>
                setValues((v) => ({ ...v, confirm: e.target.value }))
              }
            />
          )}
        </Field>
        {!online ? (
          <OfflineNote id="reset-offline">
            {REASONS.needsConnection}
          </OfflineNote>
        ) : null}
        <Button
          type="submit"
          variant="primary"
          size="lg"
          className="mt-auto w-full"
          loading={reset.isPending}
          disabledReasonId={!online ? "reset-offline" : undefined}
        >
          Change Password
        </Button>
      </form>
    </SimpleScreen>
  );
}
