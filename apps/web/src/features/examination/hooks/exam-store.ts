"use client";

import { create } from "zustand";

export type SaveState = "saved" | "saving" | "offline" | "failed";

/** UI state for one exam session. Server state (items, answers) lives in the TanStack Query cache. */
interface ExamUiState {
  attemptId: string | null;
  position: number;
  navOpen: boolean;
  submitOpen: boolean;
  exitOpen: boolean;
  timesUp: boolean;
  inflight: number;
  queued: number;
  failed: boolean;
  /** Latest op_id per position, so a slow response never overwrites a newer answer. */
  latestOp: Record<number, string>;
  reset: (attemptId: string, position: number) => void;
  setPosition: (p: number) => void;
  setNavOpen: (v: boolean) => void;
  setSubmitOpen: (v: boolean) => void;
  setExitOpen: (v: boolean) => void;
  setTimesUp: () => void;
  beginSave: (position: number, opId: string) => void;
  endSave: (result: "ok" | "queued" | "failed") => void;
  setQueued: (n: number) => void;
}

export const useExamStore = create<ExamUiState>((set) => ({
  attemptId: null,
  position: 1,
  navOpen: false,
  submitOpen: false,
  exitOpen: false,
  timesUp: false,
  inflight: 0,
  queued: 0,
  failed: false,
  latestOp: {},
  reset: (attemptId, position) =>
    set({
      attemptId,
      position,
      navOpen: false,
      submitOpen: false,
      exitOpen: false,
      timesUp: false,
      inflight: 0,
      queued: 0,
      failed: false,
      latestOp: {},
    }),
  setPosition: (position) => set({ position }),
  setNavOpen: (navOpen) => set({ navOpen }),
  setSubmitOpen: (submitOpen) => set({ submitOpen }),
  setExitOpen: (exitOpen) => set({ exitOpen }),
  setTimesUp: () => set({ timesUp: true, navOpen: false, submitOpen: false, exitOpen: false }),
  beginSave: (position, opId) => set((s) => ({ inflight: s.inflight + 1, latestOp: { ...s.latestOp, [position]: opId } })),
  endSave: (result) =>
    set((s) => ({
      inflight: Math.max(0, s.inflight - 1),
      queued: result === "queued" ? s.queued + 1 : s.queued,
      failed: result === "failed",
    })),
  setQueued: (queued) => set({ queued }),
}));

/** Header save status, derived from in-flight and queued saves. */
export function saveStateOf(s: Pick<ExamUiState, "inflight" | "queued" | "failed">): SaveState {
  if (s.inflight > 0) return "saving";
  if (s.queued > 0) return "offline";
  if (s.failed) return "failed";
  return "saved";
}
