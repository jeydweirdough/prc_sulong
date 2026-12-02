/**
 * Offline practice: downloaded sets, local runs and sync to `/practice/sync`.
 * Local scoring is feedback only. XP is never final until the server confirms the sync.
 */
import type { PracticeSetDownload, PracticeSyncRequest, PracticeSyncResponse } from "@sulong/contracts";
import { api, isApiError, newOpId } from "../api";
import { getDB, type OfflineSession, type SulongDB } from "./db";

export async function downloadPracticeSet(examId: string, db: SulongDB = getDB()) {
  const data = await api.get<PracticeSetDownload>(`/practice/sets/${examId}/download`);
  const bytes = new Blob([JSON.stringify(data)]).size;
  await db.practiceSets.put({
    exam_id: examId,
    exam: data.exam,
    items: data.items,
    downloaded_at: Date.now(),
    bytes,
  });
  return data;
}

export async function startOfflineSession(examId: string, db: SulongDB = getDB()): Promise<OfflineSession> {
  const set = await db.practiceSets.get(examId);
  if (!set) throw new Error("This practice set is not downloaded.");
  const session: OfflineSession = {
    id: newOpId(),
    op_id: newOpId(),
    exam_id: examId,
    exam_title: set.exam.title,
    started_at: new Date().toISOString(),
    finished_at: null,
    answers: [],
    local_correct: 0,
    total: set.items.length,
    status: "in_progress",
    server_attempt_id: null,
    xp_awarded: null,
    last_error: null,
  };
  await db.sessions.put(session);
  return session;
}

export type SyncSender = (body: PracticeSyncRequest) => Promise<PracticeSyncResponse>;

const defaultSender: SyncSender = (body) =>
  api.post<PracticeSyncResponse>("/practice/sync", body, { idempotencyKey: body.op_id });

/** Syncs every finished, unconfirmed session. Safe to repeat: a session's op_id never changes. */
export async function syncOfflineSessions(send: SyncSender = defaultSender, db: SulongDB = getDB()) {
  const waiting = await db.sessions.where("status").anyOf("waiting", "failed").toArray();
  let synced = 0;
  for (const s of waiting) {
    try {
      const res = await send({ op_id: s.op_id, exam_id: s.exam_id, started_at: s.started_at, answers: s.answers });
      await db.sessions.update(s.id, {
        status: "synced",
        server_attempt_id: res.attempt_id,
        xp_awarded: res.xp_awarded,
        last_error: null,
      });
      synced++;
    } catch (e) {
      if (isApiError(e) && (e.isNetwork || e.status >= 500 || e.code === "rate_limited")) break;
      await db.sessions.update(s.id, { status: "failed", last_error: isApiError(e) ? e.message : String(e) });
    }
  }
  return { synced, waiting: await db.sessions.where("status").anyOf("waiting", "failed").count() };
}

export async function waitingSessionCount(db: SulongDB = getDB()) {
  return db.sessions.where("status").anyOf("waiting", "failed").count();
}

export function xpTotal(x: OfflineSession["xp_awarded"]): number {
  if (x == null) return 0;
  if (typeof x === "number") return x;
  return x.reduce((a, b) => a + b.amount, 0);
}
