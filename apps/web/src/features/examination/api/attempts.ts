"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  AttemptReview,
  AttemptResult,
  AttemptState,
  SaveItemRequest,
  SaveItemResponse,
} from "@sulong/contracts";
import { api, newOpId } from "@/shared/lib/api";
import { qk } from "@/shared/lib/query";
import { monotonicNow } from "@/shared/lib/server-time";
import type { QueuedAnswer } from "@/shared/lib/offline/db";

/** The attempt plus the monotonic time its response arrived, for server-offset timing. */
export interface AttemptEnvelope {
  attempt: AttemptState;
  receivedAt: number;
}

export async function fetchAttempt(id: string, signal?: AbortSignal): Promise<AttemptEnvelope> {
  const attempt = await api.get<AttemptState>(`/attempts/${id}`, { signal });
  return { attempt, receivedAt: monotonicNow() };
}

export function useAttempt(id: string) {
  return useQuery({
    queryKey: qk.attempt(id),
    queryFn: ({ signal }) => fetchAttempt(id, signal),
    staleTime: Infinity,
    retry: 1,
  });
}

export function saveItem(attemptId: string, position: number, body: SaveItemRequest) {
  return api.put<SaveItemResponse>(`/attempts/${attemptId}/items/${position}`, body, { idempotencyKey: body.op_id });
}

/** Sender used by the offline answer queue. */
export const sendQueuedAnswer = (q: QueuedAnswer) =>
  saveItem(q.attempt_id, q.position, {
    selected_key: q.selected_key,
    ...(q.marked !== undefined ? { marked: q.marked } : {}),
    op_id: q.op_id,
  });

export function savePosition(attemptId: string, position: number) {
  return api.put<void>(`/attempts/${attemptId}/position`, { position });
}

export function submitAttempt(attemptId: string, opId: string) {
  return api.post<AttemptResult>(`/attempts/${attemptId}/submit`, { op_id: opId }, { idempotencyKey: opId });
}

export function useStartExam() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (examId: string) => api.post<AttemptState>(`/exams/${examId}/attempts`, undefined, { idempotencyKey: newOpId() }),
    onSuccess: (attempt) => {
      qc.setQueryData<AttemptEnvelope>(qk.attempt(attempt.id), { attempt, receivedAt: monotonicNow() });
      void qc.invalidateQueries({ queryKey: qk.overview });
      void qc.invalidateQueries({ queryKey: ["exams"] });
    },
  });
}

export function useStartReview() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<AttemptState>(`/review/attempts`, undefined, { idempotencyKey: newOpId() }),
    onSuccess: (attempt) => {
      qc.setQueryData<AttemptEnvelope>(qk.attempt(attempt.id), { attempt, receivedAt: monotonicNow() });
    },
  });
}

export function useResults(id: string) {
  return useQuery({
    queryKey: qk.results(id),
    queryFn: ({ signal }) => api.get<AttemptResult>(`/attempts/${id}/results`, { signal }),
    staleTime: 5 * 60_000,
  });
}

export function useAnswerReview(id: string) {
  return useQuery({
    queryKey: qk.review(id),
    queryFn: ({ signal }) => api.get<AttemptReview>(`/attempts/${id}/review`, { signal }),
    staleTime: 5 * 60_000,
  });
}
