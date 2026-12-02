"use client";

/**
 * Connectivity state shared by the ConnectivityStrip, disabled-with-reason
 * controls and the sync queue. Offline means the browser says so, or the last
 * API request failed at the network level.
 */
import { create } from "zustand";

interface ConnectivityState {
  online: boolean;
  /** Epoch ms of the last successful API response (server Date header when present). */
  lastOkAt: number | null;
  pendingAnswers: number;
  waitingSessions: number;
  setOnline: (online: boolean) => void;
  markOk: (serverDate?: string | null) => void;
  setPending: (p: { pendingAnswers?: number; waitingSessions?: number }) => void;
}

export const useConnectivity = create<ConnectivityState>((set) => ({
  online: true,
  lastOkAt: null,
  pendingAnswers: 0,
  waitingSessions: 0,
  setOnline: (online) => set((s) => (s.online === online ? s : { online })),
  markOk: (serverDate) => {
    const parsed = serverDate ? Date.parse(serverDate) : NaN;
    set({ online: true, lastOkAt: Number.isNaN(parsed) ? Date.now() : parsed });
  },
  setPending: (p) => set(p),
}));

export function useOnline() {
  return useConnectivity((s) => s.online);
}
