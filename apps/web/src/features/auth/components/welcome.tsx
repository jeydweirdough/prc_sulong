"use client";

import { useEffect } from "react";
import Link from "next/link";
import { MESSAGES } from "@/shared/content";
import { OnboardingWelcomeIllustration } from "@/shared/illustrations";
import { Wordmark } from "@/shared/components/wordmark";
import { buttonVariants } from "@/shared/ui/button";
import { cn } from "@/shared/lib/utils";
import { IndependenceNote } from "./auth-screen";
import { markOnboarded } from "./onboarding";

/** Welcome: illustration, heading, one line, then Create Account (primary) or Login (soft green). */
export function Welcome() {
  // Reaching Welcome means the intro is done, however the learner got here.
  useEffect(() => markOnboarded(), []);

  return (
    <div className="flex flex-1 flex-col px-6 pb-7">
      <div className="flex min-h-14 items-center pt-2">
        <Wordmark className="[&>span:last-child]:text-base" />
      </div>
      <div className="flex flex-1 flex-col items-center justify-center py-6 text-center">
        <OnboardingWelcomeIllustration className="w-full max-w-[320px]" />
        <h1 className="mt-8 text-[1.875rem] leading-tight font-bold tracking-[-0.018em]">
          Welcome
        </h1>
        <p className="mt-2 max-w-[30ch] text-[0.9375rem] text-ink-3">
          {MESSAGES.onboarding} Create an account or log in to start reviewing.
        </p>
      </div>
      <div className="flex flex-col gap-3">
        <Link
          href="/sign-up"
          className={buttonVariants({
            variant: "primary",
            size: "lg",
            className: "w-full",
          })}
        >
          Create Account
        </Link>
        <Link
          href="/sign-in"
          className={cn(
            buttonVariants({ size: "lg", className: "w-full" }),
            "border-primary-soft bg-primary-soft font-semibold text-primary hover:border-primary-fill/40 hover:bg-primary-soft",
          )}
        >
          Login
        </Link>
      </div>
      <IndependenceNote className="mt-5" />
    </div>
  );
}
