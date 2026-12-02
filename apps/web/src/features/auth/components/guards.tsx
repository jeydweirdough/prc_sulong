"use client";

import { Loader } from "@/shared/ui/loader";
import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import type { User } from "@sulong/contracts";
import { homeFor, useSession } from "../api/session";
import { isApiError } from "@/shared/lib/api";
import { ErrorState } from "@/shared/ui/states";
import { ERRORS } from "@/shared/content";

type Requirement = "learner" | "setup" | "admin";

function target(
  user: User | null,
  need: Requirement,
  pathname: string,
): string | null {
  if (!user) return `/sign-in?next=${encodeURIComponent(pathname)}`;
  if (need === "admin") return user.role === "admin" ? null : homeFor(user);
  if (need === "setup")
    return user.setup_completed && user.role !== "admin"
      ? "/home"
      : user.role === "admin"
        ? "/admin"
        : null;
  // learner portal
  if (user.role === "learner" && !user.setup_completed) return "/setup";
  return null;
}

/**
 * Client route guard. Unauthenticated users go to sign-in; learners who have not
 * finished setup go to /setup; /admin requires role admin. (The proxy already
 * bounces requests without a session cookie; this handles role and setup.)
 */
export function Guard({
  need,
  children,
  fallback,
  allowOffline = false,
}: {
  need: Requirement;
  children: React.ReactNode;
  fallback?: React.ReactNode;
  /** Render children when the session cannot be checked because the device is offline (Offline Library). */
  allowOffline?: boolean;
}) {
  const {
    data: user,
    isPending,
    isError,
    error,
    refetch,
    isRefetching,
  } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const redirect =
    isPending || isError ? null : target(user ?? null, need, pathname);

  React.useEffect(() => {
    if (redirect) router.replace(redirect);
  }, [redirect, router]);

  if (isError && !user && allowOffline && isApiError(error) && error.isNetwork)
    return <>{children}</>;
  if (isError && !user) {
    return (
      <div className="mx-auto max-w-md p-6">
        <ErrorState
          message={ERRORS.network}
          error={error}
          onRetry={() => refetch()}
          retrying={isRefetching}
        />
      </div>
    );
  }
  if (isPending || redirect) return <>{fallback ?? <GuardFallback />}</>;
  return <>{children}</>;
}

function GuardFallback() {
  return <Loader context="app" fullScreen />;
}
