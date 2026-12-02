/**
 * Offline answer queue for B05. Answers that cannot reach the server are kept
 * in IndexedDB and flushed in order on reconnect.
 *
 * - Dedupe: rows are keyed by `op_id`, so enqueueing the same op twice stores one row,
 *   and the server treats a replayed op_id as the original request.
 * - Coalesce: a newer answer for the same attempt and position supersedes older
 *   unsent ones, so only the learner's latest choice is sent.
 */
import type { SaveItemResponse } from "@sulong/contracts";
import { ApiError, isApiError } from "../api";
import { getDB, type QueuedAnswer, type SulongDB } from "./db";

export type SaveFn = (q: QueuedAnswer) => Promise<SaveItemResponse>;

type NewEntry = Omit<QueuedAnswer, "queued_at" | "tries"> & Partial<Pick<QueuedAnswer, "queued_at" | "tries">>;

export async function enqueueAnswer(entry: NewEntry, db: SulongDB = getDB()): Promise<void> {
  await db.transaction("rw", db.answerQueue, async () => {
    const existing = await db.answerQueue.get(entry.op_id);
    if (existing) return; // same op already queued: idempotent
    const older = await db.answerQueue
      .where("[attempt_id+position]")
      .equals([entry.attempt_id, entry.position])
      .toArray();
    older.sort((a, b) => b.queued_at - a.queued_at);
    // Carry the marked flag forward if the newer op did not set it.
    const marked = entry.marked ?? older[0]?.marked;
    await db.answerQueue.bulkDelete(older.map((o) => o.op_id));
    const row: QueuedAnswer = {
      ...entry,
      queued_at: entry.queued_at ?? Date.now(),
      tries: entry.tries ?? 0,
    };
    if (marked !== undefined) row.marked = marked;
    await db.answerQueue.put(row);
  });
}

export async function pendingAnswers(attemptId?: string, db: SulongDB = getDB()): Promise<QueuedAnswer[]> {
  const rows = attemptId
    ? await db.answerQueue.where("attempt_id").equals(attemptId).toArray()
    : await db.answerQueue.toArray();
  return rows.sort((a, b) => a.queued_at - b.queued_at);
}

export async function pendingCount(db: SulongDB = getDB()): Promise<number> {
  return db.answerQueue.count();
}

export interface FlushResult {
  sent: number;
  dropped: number;
  remaining: number;
  stoppedBy: ApiError | null;
  responses: SaveItemResponse[];
}

/**
 * Sends queued answers oldest first. Stops at the first transient failure (offline,
 * rate limited or a server error). Drops ops the server rejects permanently.
 */
export async function flushAnswers(send: SaveFn, db: SulongDB = getDB(), attemptId?: string): Promise<FlushResult> {
  const queue = await pendingAnswers(attemptId, db);
  const result: FlushResult = { sent: 0, dropped: 0, remaining: 0, stoppedBy: null, responses: [] };
  for (const q of queue) {
    // A newer op may have replaced this one while earlier ones were sending.
    if (!(await db.answerQueue.get(q.op_id))) continue;
    try {
      const res = await send(q);
      result.responses.push(res);
      await db.answerQueue.delete(q.op_id);
      result.sent++;
    } catch (e) {
      const err = isApiError(e) ? e : new ApiError(0, "unknown", String(e));
      if (err.isNetwork || err.code === "rate_limited" || err.status >= 500) {
        await db.answerQueue.update(q.op_id, { tries: q.tries + 1 });
        result.stoppedBy = err;
        break;
      }
      await db.answerQueue.delete(q.op_id);
      result.dropped++;
      if (err.code === "attempt_closed") result.stoppedBy = err;
    }
  }
  result.remaining = attemptId
    ? await db.answerQueue.where("attempt_id").equals(attemptId).count()
    : await db.answerQueue.count();
  return result;
}

export async function clearAttemptQueue(attemptId: string, db: SulongDB = getDB()) {
  await db.answerQueue.where("attempt_id").equals(attemptId).delete();
}
