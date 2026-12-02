"use client";

import { useEffect, useState } from "react";
import { REASONS } from "@/shared/content";
import { cn } from "@/shared/lib/utils";
import { OfflineNote } from "./offline-note";

/** A seconds countdown used to space out resend requests. */
export function useCooldown(seconds = 60) {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => setLeft((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);
  return { left, start: () => setLeft(seconds) };
}

/**
 * "Can't get email? Resubmit". A text button with a 44 px hit area. While offline, pending or
 * cooling down it stays focusable but aria-disabled, and the reason is announced.
 */
export function Resubmit({
  id,
  onResubmit,
  pending,
  online,
  cooldown,
  error,
}: {
  id: string;
  onResubmit: () => void;
  pending: boolean;
  online: boolean;
  cooldown: number;
  error?: string | null;
}) {
  const reasonId = !online
    ? `${id}-offline`
    : cooldown > 0
      ? `${id}-cooldown`
      : undefined;
  const blocked = Boolean(reasonId) || pending;
  return (
    <div className="mt-3 flex flex-col items-center gap-1">
      <p className="flex flex-wrap items-center justify-center gap-x-0.5 text-sm text-ink-3">
        Can&apos;t get email?
        <button
          type="button"
          onClick={() => {
            if (!blocked) onResubmit();
          }}
          aria-disabled={blocked || undefined}
          aria-busy={pending || undefined}
          aria-describedby={reasonId}
          className={cn(
            "inline-flex min-h-11 items-center px-1 font-semibold",
            blocked
              ? "cursor-not-allowed text-ink-3"
              : "text-primary hover:underline hover:underline-offset-4",
          )}
        >
          {pending ? "Sending…" : "Resubmit"}
        </button>
      </p>
      {cooldown > 0 ? (
        <p
          id={`${id}-cooldown`}
          className="tnum text-xs text-ink-3"
          role="status"
        >
          Sent. You can resubmit in {cooldown} s.
        </p>
      ) : null}
      {!online ? (
        <OfflineNote id={`${id}-offline`}>
          {REASONS.needsConnection}
        </OfflineNote>
      ) : null}
      {error ? (
        <p role="alert" className="text-xs font-semibold text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
