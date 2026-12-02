/**
 * IndexedDB (Dexie) storage for offline work. Nothing here is authoritative:
 * the server re-scores every answer and awards all XP.
 */
import Dexie, { type EntityTable } from "dexie";
import type { ChoiceKey, ExamCard, PracticeSetItem, XpAward } from "@sulong/contracts";

/** A pending `PUT /attempts/{id}/items/{position}`. Keyed by op_id, so a replayed enqueue never duplicates. */
export interface QueuedAnswer {
  op_id: string;
  attempt_id: string;
  position: number;
  selected_key: ChoiceKey | null;
  marked?: boolean;
  queued_at: number;
  tries: number;
}

export interface StoredPracticeSet {
  exam_id: string;
  exam: ExamCard;
  items: PracticeSetItem[];
  downloaded_at: number;
  bytes: number;
}

export type OfflineSessionStatus = "in_progress" | "waiting" | "synced" | "failed";

/** An offline practice run. `op_id` is generated once and reused on every sync retry. */
export interface OfflineSession {
  id: string;
  op_id: string;
  exam_id: string;
  exam_title: string;
  started_at: string;
  finished_at: string | null;
  answers: { question_version_id: string; selected_key: ChoiceKey; answered_at: string }[];
  local_correct: number;
  total: number;
  status: OfflineSessionStatus;
  server_attempt_id: string | null;
  xp_awarded: XpAward[] | number | null;
  last_error: string | null;
}

export class SulongDB extends Dexie {
  answerQueue!: EntityTable<QueuedAnswer, "op_id">;
  practiceSets!: EntityTable<StoredPracticeSet, "exam_id">;
  sessions!: EntityTable<OfflineSession, "id">;

  constructor(name = "sulong") {
    super(name);
    this.version(1).stores({
      answerQueue: "op_id, attempt_id, [attempt_id+position], queued_at",
      practiceSets: "exam_id, downloaded_at",
      sessions: "id, op_id, exam_id, status, started_at",
    });
  }
}

let instance: SulongDB | null = null;
export function getDB(): SulongDB {
  if (!instance) instance = new SulongDB();
  return instance;
}

/** Test hook: point the app at a fresh database. */
export function setDB(db: SulongDB | null) {
  instance = db;
}

/** Wipes all offline data (sign-out). */
export async function clearOfflineData(db: SulongDB = getDB()) {
  await Promise.all([db.answerQueue.clear(), db.practiceSets.clear(), db.sessions.clear()]);
}
