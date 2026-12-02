"use client";

import * as React from "react";
import { QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { SerwistProvider } from "@serwist/turbopack/react";
import { makeQueryClient } from "@/shared/lib/query";
import { onApiNetwork } from "@/shared/lib/api";
import { useConnectivity } from "@/shared/lib/connectivity";
import { flushAnswers, pendingCount } from "@/shared/lib/offline/answer-queue";
import { syncOfflineSessions, waitingSessionCount } from "@/shared/lib/offline/practice";
import { sendQueuedAnswer } from "@/features/examination/api/attempts";

/** Tracks connectivity and flushes offline work (answer queue, practice sessions) on reconnect. */
function SyncWorker() {
  const qc = useQueryClient();
  const setOnline = useConnectivity((s) => s.setOnline);
  const markOk = useConnectivity((s) => s.markOk);
  const setPending = useConnectivity((s) => s.setPending);
  const flushing = React.useRef(false);

  const refreshCounts = React.useCallback(async () => {
    try {
      const [a, w] = await Promise.all([pendingCount(), waitingSessionCount()]);
      setPending({ pendingAnswers: a, waitingSessions: w });
    } catch {
      /* IndexedDB unavailable (private mode): nothing queued */
    }
  }, [setPending]);

  const flush = React.useCallback(async () => {
    if (flushing.current) return;
    flushing.current = true;
    try {
      const a = await flushAnswers(sendQueuedAnswer);
      const s = await syncOfflineSessions();
      if (a.sent || a.dropped) void qc.invalidateQueries({ queryKey: ["attempts"] });
      if (s.synced) {
        void qc.invalidateQueries({ queryKey: ["me"] });
      }
    } catch {
      /* still offline */
    } finally {
      flushing.current = false;
      void refreshCounts();
    }
  }, [qc, refreshCounts]);

  React.useEffect(() => {
    setOnline(navigator.onLine);
    void refreshCounts();
    void flush();
    const up = () => {
      setOnline(true);
      void flush();
      void qc.invalidateQueries();
    };
    const down = () => setOnline(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    const off = onApiNetwork((ok, date) => {
      if (ok) {
        const wasOffline = !useConnectivity.getState().online;
        markOk(date);
        if (wasOffline) void flush();
      } else setOnline(false);
    });
    const t = setInterval(refreshCounts, 5000);
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
      off();
      clearInterval(t);
    };
  }, [flush, markOk, qc, refreshCounts, setOnline]);

  return null;
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = React.useState(makeQueryClient);
  return (
    <SerwistProvider swUrl="/serwist/sw.js" disable={process.env.NODE_ENV !== "production"}>
      <QueryClientProvider client={client}>
        <SyncWorker />
        {children}
      </QueryClientProvider>
    </SerwistProvider>
  );
}
