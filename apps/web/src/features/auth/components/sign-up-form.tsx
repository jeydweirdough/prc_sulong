"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { MESSAGES, REASONS } from "@/shared/content";
import { useOnline } from "@/shared/lib/connectivity";
import { Button } from "@/shared/ui/button";
import { Field, FormError, TextInput } from "@/shared/ui/field";
import { useSignUp } from "../api/session";
import { apiFormError, zodFieldErrors, type FieldErrors } from "./form-helpers";
import { OfflineNote } from "./offline-note";
import { TabbedAuth } from "./auth-screen";

export const PASSWORD_MIN = 10;

const schema = z.object({
  display_name: z
    .string()
    .trim()
    .min(1, "Enter your name.")
    .max(80, "Use 80 characters or fewer."),
  email: z
    .string()
    .trim()
    .min(1, "Enter your email.")
    .email("Enter a valid email."),
  password: z
    .string()
    .min(PASSWORD_MIN, `Use at least ${PASSWORD_MIN} characters.`),
});

/** A04 Sign Up. Starts a session, then A06 Email Verification. */
export function SignUpForm() {
  const router = useRouter();
  const online = useOnline();
  const signUp = useSignUp();
  const [values, setValues] = useState({
    display_name: "",
    email: "",
    password: "",
  });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const set =
    (k: keyof typeof values) => (e: React.ChangeEvent<HTMLInputElement>) =>
      setValues((v) => ({ ...v, [k]: e.target.value }));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const parsed = schema.safeParse(values);
    if (!parsed.success) {
      setErrors(zodFieldErrors(parsed.error));
      return;
    }
    setErrors({});
    signUp.mutate(parsed.data, {
      onSuccess: () => router.replace("/verify-email?new=1"),
      onError: (err) => {
        const { form, fields } = apiFormError(err);
        setErrors(fields);
        setFormError(form);
      },
    });
  };

  return (
    <TabbedAuth
      active="sign-up"
      title="Create your account"
      subtitle={MESSAGES.onboarding}
    >
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <FormError message={formError} />
        <Field id="display_name" label="Name" error={errors.display_name}>
          {(p) => (
            <TextInput
              {...p}
              autoComplete="name"
              value={values.display_name}
              onChange={set("display_name")}
            />
          )}
        </Field>
        <Field id="email" label="Email" error={errors.email}>
          {(p) => (
            <TextInput
              {...p}
              type="email"
              autoComplete="email"
              inputMode="email"
              value={values.email}
              onChange={set("email")}
            />
          )}
        </Field>
        <Field
          id="password"
          label="Password"
          hint={`At least ${PASSWORD_MIN} characters.`}
          error={errors.password}
        >
          {(p) => (
            <TextInput
              {...p}
              type="password"
              autoComplete="new-password"
              value={values.password}
              onChange={set("password")}
            />
          )}
        </Field>
        {!online ? (
          <OfflineNote id="signup-offline">{REASONS.signUpOffline}</OfflineNote>
        ) : null}
        <Button
          type="submit"
          variant="primary"
          size="lg"
          className="mt-2 w-full"
          loading={signUp.isPending}
          disabledReasonId={!online ? "signup-offline" : undefined}
        >
          Create Account
        </Button>
      </form>
    </TabbedAuth>
  );
}
