"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { z } from "zod";
import { ACTIONS, ERRORS, MESSAGES, REASONS } from "@/shared/content";
import { useOnline } from "@/shared/lib/connectivity";
import { Button } from "@/shared/ui/button";
import { Field, FormError, TextInput } from "@/shared/ui/field";
import { PasswordInput } from "@/shared/ui/password-input";
import { homeFor, useSignIn } from "../api/session";
import {
  apiFormError,
  safeNext,
  zodFieldErrors,
  type FieldErrors,
} from "./form-helpers";
import { OfflineNote } from "./offline-note";
import { TabbedAuth } from "./auth-screen";

const schema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Enter your email.")
    .email("Enter a valid email."),
  password: z.string().min(1, "Enter your password."),
});

/**
 * Local dev accounts (apps/api/.env bootstrap admin + the seeded dev learner). Rendered only under
 * `next dev`: the NODE_ENV check is a build-time constant, so production bundles drop this block.
 */
const DEV_ACCOUNTS =
  process.env.NODE_ENV === "development"
    ? [
        {
          label: "Admin",
          email: "admin@sulong.local",
          password: "change-me-now-please",
        },
        {
          label: "Learner",
          email: "learner@sulong.local",
          password: "learner-pass-123",
        },
      ]
    : [];

/** A03 Sign In. Failure messages stay generic so they never reveal whether an account exists. */
export function SignInForm() {
  const router = useRouter();
  const params = useSearchParams();
  const online = useOnline();
  const signIn = useSignIn();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const parsed = schema.safeParse({ email, password });
    if (!parsed.success) {
      setErrors(zodFieldErrors(parsed.error));
      return;
    }
    setErrors({});
    signIn.mutate(parsed.data, {
      onSuccess: ({ user }) => {
        const dest = homeFor(user);
        router.replace(dest === "/home" ? safeNext(params.get("next")) : dest);
      },
      onError: (err) => {
        const { form, fields } = apiFormError(err, { generic: ERRORS.signIn });
        setErrors(fields);
        setFormError(form);
      },
    });
  };

  return (
    <TabbedAuth
      active="sign-in"
      title="Welcome back"
      subtitle={MESSAGES.signIn}
    >
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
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
        <Field id="password" label="Password" error={errors.password}>
          {(p) => (
            <PasswordInput
              {...p}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          )}
        </Field>
        <Link
          href="/forgot-password"
          className="-mt-2 -mb-1 inline-flex min-h-11 items-center self-end text-sm font-semibold text-primary hover:underline hover:underline-offset-4"
        >
          Forgot Password?
        </Link>
        {!online ? (
          <OfflineNote id="signin-offline">{REASONS.signInOffline}</OfflineNote>
        ) : null}
        <Button
          type="submit"
          variant="primary"
          size="lg"
          className="w-full"
          loading={signIn.isPending}
          disabledReasonId={!online ? "signin-offline" : undefined}
        >
          {ACTIONS.signIn}
        </Button>
        {DEV_ACCOUNTS.length ? (
          <div className="flex flex-col gap-2 rounded-control border border-dashed border-line-strong p-3">
            <p className="text-xs text-ink-3">
              Development only: fill a test account
            </p>
            <div className="flex gap-2">
              {DEV_ACCOUNTS.map((a) => (
                <Button
                  key={a.email}
                  size="md"
                  variant="secondary"
                  className="flex-1"
                  onClick={() => {
                    setEmail(a.email);
                    setPassword(a.password);
                    setErrors({});
                    setFormError(null);
                  }}
                >
                  {a.label}
                </Button>
              ))}
            </div>
          </div>
        ) : null}
      </form>
    </TabbedAuth>
  );
}
