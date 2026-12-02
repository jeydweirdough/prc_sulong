"use client";

import { WifiOff } from "lucide-react";
import { useConnectivity } from "@/shared/lib/connectivity";
import { clockTime } from "@/shared/lib/format";

/**
 * "You're offline. Showing data from 8:42 PM. 1 session waiting to sync."
 * Occupies no space while online, so it appears without shifting the layout above it.
 */
export function ConnectivityStrip({ detail }: { detail?: string }) {
  const online = useConnectivity((s) => s.online);
  const lastOkAt = useConnectivity((s) => s.lastOkAt);
  const waiting = useConnectivity((s) => s.waitingSessions + (s.pendingAnswers > 0 ? 1 : 0));
  return (
    <div role="status" aria-live="polite">
      {!online ? (
        <div className="flex items-center gap-2.5 border-b border-line bg-surface-2 px-4 py-2.5 text-sm md:px-6">
          <WifiOff aria-hidden className="size-4 shrink-0" />
          <span>
            <strong className="font-semibold">You&apos;re offline.</strong>{" "}
            {detail ??
              (lastOkAt ? `Showing data from ${clockTime(lastOkAt)}.` : "Practice and downloaded Review still work.")}
            {waiting > 0 ? ` ${waiting} ${waiting === 1 ? "session" : "sessions"} waiting to sync.` : ""}
          </span>
        </div>
      ) : null}
    </div>
  );
}
