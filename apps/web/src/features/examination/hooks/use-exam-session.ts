"use client";

import { useCallback, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import type { AttemptItem, ChoiceKey } from "@sulong/contracts";
import { isApiError, newOpId } from "@/shared/lib/api";
import { useConnectivity } from "@/shared/lib/connectivity";
import { qk } from "@/shared/lib/query";
import { enqueueAnswer, flushAnswers, pendingAnswers } from "@/shared/lib/offline/answer-queue";
import { saveItem, savePosition, sendQueuedAnswer, useAttempt, type AttemptEnvelope } from "../api/attempts";
import { useExamStore } from "./exam-store";

function patchItem(env: AttemptEnvelope | undefined, position: number, patch: Partial<AttemptItem>): AttemptEnvelope | undefined {
  if (!env) return env;
  return {
    ...env,
    attempt: {
      ...env.attempt,
      items: env.attempt.items.map((it) => (it.position === position ? { ...it, ...patch } : it)),
    },
  };
}

/**
 * Exam session wiring: loads the attempt, overlays answers still queued offline,
 * auto-saves each change with a fresh op_id, queues to IndexedDB when offline and
 * flushes on mount and on reconnect.
 */
export function useExamSession(attemptId: string) {
  const qc = useQueryClient();
  const router = useRouter();
  const query = useAttempt(attemptId);
  const online = useConnectivity((s) => s.online);
  const key = qk.attempt(attemptId);
  const initialized = useRef<string | null>(null);
  const store = useExamStore;

  const goToResults = useCallback(() => {
    void qc.invalidateQueries({ queryKey: qk.overview });
    router.replace(`/attempts/${attemptId}/results`);
  }, [attemptId, qc, router]);

  const refreshQueued = useCallback(async () => {
    try {
      store.getState().setQueued((await pendingAnswers(attemptId)).length);
    } catch {
      /* IndexedDB unavailable */
    }
  }, [attemptId, store]);

  const flush = useCallback(async () => {
    try {
      const res = await flushAnswers(sendQueuedAnswer, undefined, attemptId);
      for (const r of res.responses) {
        qc.setQueryData<AttemptEnvelope>(key, (env) => patchItem(env, r.item.position, r.item));
      }
      if (res.stoppedBy?.code === "attempt_closed") goToResults();
      return res;
    } finally {
      await refreshQueued();
    }
  }, [attemptId, goToResults, key, qc, refreshQueued]);

  // First load: reset UI state, overlay queued answers, resume at current_position.
  const attempt = query.data?.attempt;
  useEffect(() => {
    if (!attempt || initialized.current === attemptId) return;
    initialized.current = attemptId;
    store.getState().reset(attemptId, Math.min(Math.max(1, attempt.current_position), attempt.items.length));
    void (async () => {
      try {
        const queued = await pendingAnswers(attemptId);
        for (const q of queued) {
          qc.setQueryData<AttemptEnvelope>(key, (env) =>
            patchItem(env, q.position, { selected_key: q.selected_key, ...(q.marked !== undefined ? { marked: q.marked } : {}) }),
          );
        }
        store.getState().setQueued(queued.length);
        if (queued.length && navigator.onLine) await flush();
      } catch {
        /* nothing queued */
      }
    })();
  }, [attempt, attemptId, flush, key, qc, store]);

  // Reconnect: send anything queued for this attempt.
  useEffect(() => {
    if (online && initialized.current === attemptId) void flush();
  }, [online, attemptId, flush]);

  const persist = useCallback(
    async (position: number, selected_key: ChoiceKey | null | undefined, marked: boolean | undefined) => {
      const op_id = newOpId();
      const s = store.getState();
      s.beginSave(position, op_id);
      try {
        // Omitting selected_key keeps the stored answer (mark-only saves).
        const res = await saveItem(attemptId, position, {
          ...(selected_key !== undefined ? { selected_key } : {}),
          ...(marked !== undefined ? { marked } : {}),
          op_id,
        });
        if (store.getState().latestOp[position] === op_id) {
          qc.setQueryData<AttemptEnvelope>(key, (env) => patchItem(env, position, res.item));
        }
        store.getState().endSave("ok");
      } catch (e) {
        if (isApiError(e) && e.code === "conflict") {
          // Answer already locked on the server (immediate feedback): show the server's state.
          void qc.invalidateQueries({ queryKey: key });
          store.getState().endSave("ok");
          return;
        }
        if (isApiError(e) && e.code === "attempt_closed") {
          store.getState().endSave("failed");
          goToResults();
          return;
        }
        if (isApiError(e) && (e.isNetwork || e.status >= 500 || e.code === "rate_limited")) {
          try {
            const current = qc.getQueryData<AttemptEnvelope>(key)?.attempt.items.find((i) => i.position === position);
            await enqueueAnswer({
              op_id,
              attempt_id: attemptId,
              position,
              selected_key: selected_key !== undefined ? selected_key : (current?.selected_key ?? null),
              ...(marked !== undefined ? { marked } : {}),
            });
            store.getState().endSave("queued");
            await refreshQueued();
            return;
          } catch {
            /* fall through */
          }
        }
        store.getState().endSave("failed");
      }
    },
    [attemptId, goToResults, key, qc, refreshQueued, store],
  );

  const answer = useCallback(
    (position: number, choice: ChoiceKey) => {
      const env = qc.getQueryData<AttemptEnvelope>(key);
      const item = env?.attempt.items.find((i) => i.position === position);
      if (!item || item.selected_key === choice) return;
      // Practice and Review (immediate feedback) lock an item once answered; the API rejects changes with 409.
      if (env?.attempt.feedback === "immediate" && item.selected_key != null) return;
      qc.setQueryData<AttemptEnvelope>(key, (e) => patchItem(e, position, { selected_key: choice, feedback: null }));
      void persist(position, choice, undefined);
    },
    [key, persist, qc],
  );

  const toggleMark = useCallback(
    (position: number) => {
      const env = qc.getQueryData<AttemptEnvelope>(key);
      const item = env?.attempt.items.find((i) => i.position === position);
      if (!item) return;
      const marked = !item.marked;
      qc.setQueryData<AttemptEnvelope>(key, (e) => patchItem(e, position, { marked }));
      void persist(position, undefined, marked);
    },
    [key, persist, qc],
  );

  const goTo = useCallback(
    (position: number) => {
      const total = qc.getQueryData<AttemptEnvelope>(key)?.attempt.items.length ?? 1;
      const p = Math.min(Math.max(1, position), total);
      store.getState().setPosition(p);
      savePosition(attemptId, p).catch(() => {
        /* position is a convenience; the queue covers answers */
      });
    },
    [attemptId, key, qc, store],
  );

  return { query, answer, toggleMark, goTo, flush, goToResults };
}
