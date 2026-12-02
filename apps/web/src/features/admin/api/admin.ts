"use client";

import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import type {
  AdminSubject,
  AdminTopic,
  AdminCompetency,
  Page,
} from "@sulong/contracts";
import { api, type QueryValue } from "@/shared/lib/api";
import { qk } from "@/shared/lib/query";

/** Admin data is never served from an offline cache: always ask the network. */
export const adminQueryDefaults = { networkMode: "online" as const, staleTime: 15_000 };

/**
 * Cursor-paginated list with Load More. Filters are part of the key, so changing a
 * filter starts a fresh server-side query from the first page.
 */
export function useCursorList<T>(
  key: QueryKey,
  path: string,
  filters: Record<string, QueryValue>,
  opts: { limit?: number; refetchInterval?: number | false; enabled?: boolean } = {},
) {
  const q = useInfiniteQuery({
    ...adminQueryDefaults,
    queryKey: key,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) =>
      api.get<Page<T>>(path, { signal, query: { ...filters, cursor: pageParam, limit: opts.limit ?? 25 } }),
    getNextPageParam: (last) => last.next_cursor ?? null,
    refetchInterval: opts.refetchInterval,
    enabled: opts.enabled,
  });
  const items = q.data?.pages.flatMap((p) => p.items) ?? [];
  return { ...q, items };
}

export function useAdminQuery<T>(key: QueryKey, path: string, opts: { query?: Record<string, QueryValue>; enabled?: boolean; refetchInterval?: number } = {}) {
  return useQuery({
    ...adminQueryDefaults,
    queryKey: key,
    queryFn: ({ signal }) => api.get<T>(path, { signal, query: opts.query }),
    enabled: opts.enabled,
    refetchInterval: opts.refetchInterval,
  });
}

type Method = "post" | "put" | "patch" | "del";

/**
 * An admin mutation that invalidates the given keys on success. `path` may be a
 * function of the variables. Variables are sent as the JSON body (except DELETE).
 */
export function useAdminMutation<TVars = unknown, TRes = unknown>(
  method: Method,
  path: string | ((v: TVars) => string),
  invalidate: QueryKey[] = [],
  opts: { body?: (v: TVars) => unknown; onSuccess?: (res: TRes, v: TVars) => void } = {},
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: TVars) => {
      const p = typeof path === "function" ? path(v) : path;
      const body = opts.body ? opts.body(v) : v;
      if (method === "del") return api.del<TRes>(p);
      return api[method]<TRes>(p, body);
    },
    onSuccess: async (res, v) => {
      opts.onSuccess?.(res, v);
      await Promise.all(invalidate.map((k) => qc.invalidateQueries({ queryKey: k })));
    },
  });
}

// ---------------------------------------------------------------- catalog (used across screens)

export function useSubjects() {
  return useAdminQuery<AdminSubject[]>(qk.admin.subjects, "/admin/subjects");
}

export function useTopics(subjectId: string | null | undefined) {
  return useAdminQuery<AdminTopic[]>(qk.admin.topics(subjectId ?? ""), "/admin/topics", {
    query: { subject_id: subjectId ?? undefined },
    enabled: Boolean(subjectId),
  });
}

/** Every topic across subjects (the import's AI prompt lists all real codes). */
export function useAllTopics() {
  return useAdminQuery<AdminTopic[]>(qk.admin.topics("all"), "/admin/topics");
}

export function useCompetencies(topicId: string | null | undefined) {
  return useAdminQuery<AdminCompetency[]>(qk.admin.competencies(topicId ?? ""), `/admin/topics/${topicId}/competencies`, {
    enabled: Boolean(topicId),
  });
}
