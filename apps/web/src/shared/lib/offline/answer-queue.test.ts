import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SaveItemResponse } from "@sulong/contracts";
import { ApiError } from "../api";
import { SulongDB } from "./db";
import { enqueueAnswer, flushAnswers, pendingAnswers } from "./answer-queue";
import { syncOfflineSessions } from "./practice";

let db: SulongDB;
let n = 0;
beforeEach(async () => {
  db = new SulongDB(`test-${++n}`);
  await db.open();
});
afterEach(async () => {
  db.close();
  await db.delete();
});

const ok = (position: number): SaveItemResponse => ({
  item: { position, question_id: "q", stem: "", choices: [], selected_key: "A", marked: false, hint: null, feedback: null },
  server_now: "2026-11-29T12:00:00Z",
});

describe("answer queue", () => {
  it("dedupes by op_id: enqueueing the same op twice stores one row", async () => {
    const e = { op_id: "op-1", attempt_id: "a1", position: 3, selected_key: "B" };
    await enqueueAnswer(e, db);
    await enqueueAnswer(e, db);
    expect(await pendingAnswers("a1", db)).toHaveLength(1);
  });

  it("coalesces: a newer answer for the same position replaces older unsent ones", async () => {
    await enqueueAnswer({ op_id: "op-1", attempt_id: "a1", position: 3, selected_key: "A", marked: true, queued_at: 1 }, db);
    await enqueueAnswer({ op_id: "op-2", attempt_id: "a1", position: 3, selected_key: "C", queued_at: 2 }, db);
    await enqueueAnswer({ op_id: "op-3", attempt_id: "a1", position: 4, selected_key: "D", queued_at: 3 }, db);
    const rows = await pendingAnswers("a1", db);
    expect(rows.map((r) => r.op_id)).toEqual(["op-2", "op-3"]);
    expect(rows[0].selected_key).toBe("C");
    expect(rows[0].marked).toBe(true); // carried forward
  });

  it("flushes in order with each op's own op_id and empties the queue", async () => {
    await enqueueAnswer({ op_id: "op-1", attempt_id: "a1", position: 1, selected_key: "A", queued_at: 1 }, db);
    await enqueueAnswer({ op_id: "op-2", attempt_id: "a1", position: 2, selected_key: "B", queued_at: 2 }, db);
    const send = vi.fn(async (q: { position: number; op_id: string }) => ok(q.position));
    const res = await flushAnswers(send, db);
    expect(send.mock.calls.map((c) => c[0].op_id)).toEqual(["op-1", "op-2"]);
    expect(res).toMatchObject({ sent: 2, remaining: 0 });
  });

  it("stops at a network failure and keeps the op for the next flush", async () => {
    await enqueueAnswer({ op_id: "op-1", attempt_id: "a1", position: 1, selected_key: "A", queued_at: 1 }, db);
    await enqueueAnswer({ op_id: "op-2", attempt_id: "a1", position: 2, selected_key: "B", queued_at: 2 }, db);
    const send = vi.fn(async () => {
      throw new ApiError(0, "network", "offline");
    });
    const res = await flushAnswers(send, db);
    expect(send).toHaveBeenCalledTimes(1);
    expect(res.remaining).toBe(2);
    expect((await db.answerQueue.get("op-1"))?.tries).toBe(1);

    // Replay with the same op_id once back online.
    const sent: string[] = [];
    await flushAnswers(async (q) => (sent.push(q.op_id), ok(q.position)), db);
    expect(sent).toEqual(["op-1", "op-2"]);
  });

  it("drops ops for a closed attempt and reports it", async () => {
    await enqueueAnswer({ op_id: "op-1", attempt_id: "a1", position: 1, selected_key: "A" }, db);
    const res = await flushAnswers(async () => {
      throw new ApiError(409, "attempt_closed", "closed");
    }, db);
    expect(res.dropped).toBe(1);
    expect(res.stoppedBy?.code).toBe("attempt_closed");
    expect(await db.answerQueue.count()).toBe(0);
  });
});

describe("offline practice sync", () => {
  it("syncs a finished session with its fixed op_id and only marks it synced on server confirmation", async () => {
    await db.sessions.put({
      id: "s1",
      op_id: "op-sync-1",
      exam_id: "e1",
      exam_title: "Practice",
      started_at: "2026-11-29T10:00:00Z",
      finished_at: "2026-11-29T10:10:00Z",
      answers: [{ question_version_id: "qv1", selected_key: "A", answered_at: "2026-11-29T10:01:00Z" }],
      local_correct: 1,
      total: 1,
      status: "waiting",
      server_attempt_id: null,
      xp_awarded: null,
      last_error: null,
    });
    const offline = vi.fn(async () => {
      throw new ApiError(0, "network", "offline");
    });
    await syncOfflineSessions(offline, db);
    expect((await db.sessions.get("s1"))?.status).toBe("waiting");

    const bodies: string[] = [];
    await syncOfflineSessions(async (b) => (bodies.push(b.op_id), { attempt_id: "att-9", xp_awarded: [{ event: "Practice complete", amount: 100 }] }), db);
    const s = await db.sessions.get("s1");
    expect(bodies).toEqual(["op-sync-1"]);
    expect(s?.status).toBe("synced");
    expect(s?.server_attempt_id).toBe("att-9");
  });
});
