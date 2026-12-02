"use client";

import { useQuery } from "@tanstack/react-query";
import type { Overview } from "@sulong/contracts";
import { api } from "@/shared/lib/api";
import { qk } from "@/shared/lib/query";
import { monotonicNow } from "@/shared/lib/server-time";

export interface OverviewEnvelope {
  overview: Overview;
  receivedAt: number;
}

export function useOverview(opts: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: qk.overview,
    queryFn: async ({ signal }): Promise<OverviewEnvelope> => ({
      overview: await api.get<Overview>("/me/overview", { signal }),
      receivedAt: monotonicNow(),
    }),
    staleTime: 60_000,
    enabled: opts.enabled ?? true,
  });
}
