"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { homeFor, useSession } from "../api/session";
import { BrandLockup } from "@/shared/components/wordmark";
import { ERRORS, TAGLINE } from "@/shared/content";
import { ErrorState } from "@/shared/ui/states";

export const ONBOARDED_KEY = "sulong-onboarded";

/** A01 Splash: routes by session and role. First launch without a session goes to the onboarding carousel (/onboarding), then Welcome; a device that has seen it goes to sign-in. */
export function Splash() {
  const router = useRouter();
  const {
    data: user,
    isPending,
    isError,
    error,
    refetch,
    isRefetching,
  } = useSession();

  useEffect(() => {
    if (isPending || isError) return;
    if (user) {
      router.replace(homeFor(user));
      return;
    }
    let onboarded = false;
    try {
      onboarded = localStorage.getItem(ONBOARDED_KEY) === "1";
    } catch {
      /* storage blocked */
    }
    router.replace(onboarded ? "/sign-in" : "/onboarding");
  }, [isPending, isError, user, router]);

  return (
    <main
      id="main"
      className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-3 px-5 text-center"
    >
      <h1 className="sr-only">Sulong</h1>
      <BrandLockup />
      <p className="text-ink-2">{TAGLINE}</p>
      {isError ? (
        <ErrorState
          message={ERRORS.network}
          error={error}
          onRetry={() => void refetch()}
          retrying={isRefetching}
        />
      ) : (
        <p className="sr-only" role="status">
          Loading
        </p>
      )}
    </main>
  );
}
