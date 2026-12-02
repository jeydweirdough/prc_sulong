"use client";

import { useEffect, useMemo, useState } from "react";
import { createServerClock, monotonicNow } from "./server-time";

/**
 * Remaining ms for a server deadline, ticking once a second.
 * `receivedAt` is the monotonic time the payload carrying `serverNow` arrived.
 */
export function useCountdown(serverNow: string | null | undefined, deadlineAt: string | null | undefined, receivedAt?: number) {
  const clock = useMemo(
    () => (serverNow && deadlineAt ? createServerClock(serverNow, deadlineAt, receivedAt ?? monotonicNow()) : null),
    [serverNow, deadlineAt, receivedAt],
  );
  // A tick counter re-renders once a second; the value itself is always derived from the clock.
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!clock) return;
    const t = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [clock]);
  return clock ? clock.remainingMs() : null;
}
