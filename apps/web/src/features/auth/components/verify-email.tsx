"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ACTIONS, ERRORS } from "@/shared/content";
import { isApiError } from "@/shared/lib/api";
import { useOnline } from "@/shared/lib/connectivity";
import { buttonVariants } from "@/shared/ui/button";
import { FormError } from "@/shared/ui/field";
import { Skeleton } from "@/shared/ui/skeleton";
import {
  useResendVerification,
  useSession,
  useVerifyEmail,
} from "../api/session";
import { SimpleScreen, SuccessScreen } from "./auth-screen";
import { Resubmit, useCooldown } from "./resubmit";

const primaryFull = buttonVariants({
  variant: "primary",
  size: "lg",
  className: "w-full",
});

/**
 * A06 Email Verification. A ?token= link verifies automatically; otherwise the learner sees the
 * post-sign-up success screen (?new=1) or "Check your email", and can resubmit (60 s cooldown).
 */
export function VerifyEmail() {
  const params = useSearchParams();
  const token = params.get("token");
  const isNew = params.get("new") === "1";
  const online = useOnline();
  const { data: user, isPending: sessionPending } = useSession();
  const verify = useVerifyEmail();
  const resend = useResendVerification();
  const cooldown = useCooldown();
  const [resendError, setResendError] = useState<string | null>(null);
  const tried = useRef(false);

  useEffect(() => {
    if (token && !tried.current) {
      tried.current = true;
      verify.mutate(token);
    }
  }, [token, verify]);

  const verified = verify.isSuccess || user?.email_verified;
  const next =
    user && !user.setup_completed ? "/setup" : user ? "/home" : "/sign-in";
  const nextLabel = user ? ACTIONS.continue : ACTIONS.signIn;

  const onResend = () => {
    setResendError(null);
    resend.mutate(undefined, {
      onSuccess: () => cooldown.start(),
      onError: (e) => {
        if (isApiError(e) && e.code === "rate_limited") cooldown.start();
        setResendError(
          isApiError(e) && e.isNetwork
            ? ERRORS.network
            : isApiError(e) && e.code === "rate_limited"
              ? ERRORS.rateLimited
              : ERRORS.generic,
        );
      },
    });
  };

  const resubmit = (
    <Resubmit
      id="resend"
      onResubmit={onResend}
      pending={resend.isPending}
      online={online}
      cooldown={cooldown.left}
      error={resendError}
    />
  );

  if (token && verify.isPending) {
    return (
      <SimpleScreen
        title="Verify Your Email"
        subtitle="Checking your verification link."
      >
        <div
          aria-busy="true"
          aria-live="polite"
          className="flex flex-col gap-2"
        >
          <Skeleton className="h-5 w-2/3" />
          <Skeleton className="h-4 w-full" />
          <p className="sr-only">Verifying</p>
        </div>
      </SimpleScreen>
    );
  }

  if (verified) {
    return (
      <SuccessScreen
        title="Email Verified"
        body="You're ready to set up your track."
        action={
          <Link href={next} className={primaryFull}>
            {nextLabel}
          </Link>
        }
      />
    );
  }

  if (verify.isError) {
    return (
      <SimpleScreen
        title="Verify Your Email"
        subtitle="Keep this page open while you check your inbox."
      >
        <div className="flex flex-1 flex-col gap-4">
          <FormError message="This verification link has expired or was already used. Send a new one." />
          {resubmit}
          {user ? (
            <Link href={next} className={`${primaryFull} mt-auto`}>
              {ACTIONS.continue}
            </Link>
          ) : null}
        </div>
      </SimpleScreen>
    );
  }

  const sentTo = sessionPending
    ? "We sent a verification link."
    : user
      ? `We sent a link to ${user.email}.`
      : "We sent a verification link to your email.";

  return (
    <SuccessScreen
      title={isNew ? "Success" : "Check your email"}
      body={
        <>
          {isNew ? "Your account is ready. " : null}
          {sentTo} It can take a few minutes to arrive.
        </>
      }
      action={
        <Link href={next} className={primaryFull}>
          {nextLabel}
        </Link>
      }
    >
      {resubmit}
    </SuccessScreen>
  );
}
