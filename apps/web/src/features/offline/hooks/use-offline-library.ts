"use client";

import { useEffect, useState } from "react";
import { liveQuery } from "dexie";
import { getDB, type OfflineSession, type StoredPracticeSet } from "@/shared/lib/offline/db";

/** Subscribes to a Dexie live query. Returns undefined until the first result. */
export function useLive<T>(query: () => Promise<T>, deps: unknown[] = []): T | undefined {
  const [value, setValue] = useState<T | undefined>(undefined);
  useEffect(() => {
    const sub = liveQuery(query).subscribe({
      next: (v) => setValue(v),
      error: () => setValue(undefined),
    });
    return () => sub.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return value;
}

export interface OfflineLibrary {
  sets: StoredPracticeSet[];
  sessions: OfflineSession[];
  totalBytes: number;
}

export function useOfflineLibrary(): OfflineLibrary | undefined {
  return useLive(async () => {
    const db = getDB();
    const [sets, sessions] = await Promise.all([
      db.practiceSets.orderBy("downloaded_at").reverse().toArray(),
      db.sessions.orderBy("started_at").reverse().toArray(),
    ]);
    return { sets, sessions, totalBytes: sets.reduce((s, x) => s + x.bytes, 0) };
  });
}
