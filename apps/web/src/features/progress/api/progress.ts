"use client";

import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import type { Analytics, AttemptSummary, GoalPeriod, GoalProgress, Page, ProgressDetail } from "@sulong/contracts";
import { api } from "@/shared/lib/api";
import { qk } from "@/shared/lib/query";

export function useGoals(period: GoalPeriod) {
  return useQuery({
    queryKey: qk.goals(period),
    queryFn: ({ signal }) => api.get<GoalProgress[]>("/me/goals", { signal, query: { period } }),
  });
}

export function useProgressDetail() {
  return useQuery({
    queryKey: qk.progress,
    queryFn: ({ signal }) => api.get<ProgressDetail>("/me/progress", { signal }),
  });
}

export function useAnalytics() {
  return useQuery({
    queryKey: qk.analytics,
    queryFn: ({ signal }) => api.get<Analytics>("/me/analytics", { signal }),
  });
}

export function useHistory(limit = 25) {
  return useInfiniteQuery({
    queryKey: qk.history,
    initialPageParam: null as string | null,
    queryFn: ({ signal, pageParam }) =>
      api.get<Page<AttemptSummary>>("/me/attempts", { signal, query: { cursor: pageParam, limit } }),
    getNextPageParam: (last) => last.next_cursor,
  });
}
