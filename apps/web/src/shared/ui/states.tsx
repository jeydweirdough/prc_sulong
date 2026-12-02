"use client";

import * as React from "react";
import { AlertCircle, RotateCw, WifiOff } from "lucide-react";
import { ACTIONS, ERRORS } from "@/shared/content";
import { isApiError } from "@/shared/lib/api";
import { cn } from "@/shared/lib/utils";
import { Button } from "./button";
import { Mark } from "./mark";

/** Explains what will appear and how to make it appear, with at most one action. */
export function EmptyState({
  children,
  action,
  className,
}: {
  children: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-start gap-2 py-2", className)}>
      <p className="max-w-[60ch] text-sm text-ink-2">{children}</p>
      {action}
    </div>
  );
}

/** Section-level error. Names the problem and offers Try Again; sibling sections stay usable. */
export function ErrorState({
  message,
  error,
  onRetry,
  retrying,
  className,
}: {
  message: string;
  error?: unknown;
  onRetry?: () => void;
  retrying?: boolean;
  className?: string;
}) {
  const offline = isApiError(error) && error.isNetwork;
  const Icon = offline ? WifiOff : AlertCircle;
  return (
    <div role="alert" className={cn("flex items-start gap-2.5 py-1", className)}>
      <Icon aria-hidden className="mt-0.5 size-5 shrink-0 text-danger" />
      <div className="flex flex-col items-start gap-2">
        <p className="text-sm">{offline ? `${message} ${ERRORS.network}` : message}</p>
        {onRetry ? (
          <Button size="md" variant="secondary" onClick={onRetry} loading={retrying}>
            {!retrying ? <RotateCw aria-hidden /> : null}
            {ACTIONS.tryAgain}
          </Button>
        ) : null}
      </div>
    </div>
  );
}

/** Inline helper explaining why a control is disabled. Give it an id and point the control at it. */
export function DisabledReason({
  id,
  children,
  icon = "alert",
  className,
}: {
  id: string;
  children: React.ReactNode;
  icon?: "alert" | "offline";
  className?: string;
}) {
  const Icon = icon === "offline" ? WifiOff : AlertCircle;
  return (
    <p id={id} className={cn("flex items-center gap-1.5 text-xs text-ink-2", className)}>
      <Icon aria-hidden className="size-4 shrink-0" />
      {children}
    </p>
  );
}

/** Polite inline success confirmation next to a form's submit button (tick + short sentence). */
export function SuccessNote({ children, className }: { children?: React.ReactNode; className?: string }) {
  return (
    <p role="status" className={cn("inline-flex items-center gap-1.5 font-label text-xs font-bold text-success", className)}>
      {children ? (
        <>
          <Mark kind="tick" size={16} />
          {children}
        </>
      ) : null}
    </p>
  );
}
