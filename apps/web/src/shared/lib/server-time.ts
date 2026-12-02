/**
 * Server-authoritative time. The remaining time on an attempt is always
 *   (deadline_at - server_now) - (monotonic time elapsed since the response arrived)
 * The client wall clock is never used to decide how much time is left, so a
 * wrong or changed device clock cannot add or remove time.
 */
export type MonotonicNow = () => number;

export const monotonicNow: MonotonicNow = () =>
  typeof performance !== "undefined" ? performance.now() : Date.now();

export interface ServerClock {
  /** Remaining milliseconds until the deadline (never below 0), or null when untimed. */
  remainingMs(now?: number): number | null;
  /** Best estimate of the current server time in epoch ms. */
  serverNowMs(now?: number): number;
  expired(now?: number): boolean;
}

export function createServerClock(
  serverNow: string,
  deadlineAt: string | null,
  receivedAt: number = monotonicNow(),
  nowFn: MonotonicNow = monotonicNow,
): ServerClock {
  const serverMs = Date.parse(serverNow);
  const deadlineMs = deadlineAt ? Date.parse(deadlineAt) : null;
  if (Number.isNaN(serverMs)) throw new Error(`Invalid server_now: ${serverNow}`);
  const initialRemaining = deadlineMs == null ? null : deadlineMs - serverMs;

  const elapsed = (now: number) => Math.max(0, now - receivedAt);

  return {
    remainingMs(now = nowFn()) {
      if (initialRemaining == null) return null;
      return Math.max(0, initialRemaining - elapsed(now));
    },
    serverNowMs(now = nowFn()) {
      return serverMs + elapsed(now);
    },
    expired(now = nowFn()) {
      if (initialRemaining == null) return false;
      return initialRemaining - elapsed(now) <= 0;
    },
  };
}

/** Thresholds (ms) at which B05 announces the remaining time to screen readers. */
export const TIMER_ANNOUNCE_AT = [30 * 60_000, 10 * 60_000, 5 * 60_000, 60_000] as const;

/** Returns the threshold crossed between two readings, if any. */
export function crossedThreshold(prevMs: number | null, nextMs: number | null): number | null {
  if (prevMs == null || nextMs == null) return null;
  for (const t of TIMER_ANNOUNCE_AT) {
    if (prevMs > t && nextMs <= t) return t;
  }
  return null;
}
