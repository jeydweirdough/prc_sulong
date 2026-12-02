import { QueryClient } from "@tanstack/react-query";
import { isApiError } from "./api";

/** Query keys in one place so invalidation stays consistent across features. */
export const qk = {
  me: ["auth", "me"] as const,
  profile: ["me", "profile"] as const,
  specializations: ["catalog", "specializations"] as const,
  overview: ["me", "overview"] as const,
  modes: ["exams", "modes"] as const,
  exams: (mode: string) => ["exams", "list", mode] as const,
  exam: (id: string) => ["exams", "detail", id] as const,
  attempt: (id: string) => ["attempts", id] as const,
  results: (id: string) => ["attempts", id, "results"] as const,
  review: (id: string) => ["attempts", id, "review"] as const,
  history: ["me", "attempts"] as const,
  goals: (period: string) => ["me", "goals", period] as const,
  progress: ["me", "progress"] as const,
  analytics: ["me", "analytics"] as const,
  achievements: ["me", "achievements"] as const,
  rewards: ["me", "rewards"] as const,
  leaderboard: ["leaderboard"] as const,
  notifications: ["me", "notifications"] as const,
  announcements: ["announcements"] as const,
  /** Admin portal. Every key starts with "admin" so sign-out and role changes can drop them together. */
  admin: {
    all: ["admin"] as const,
    overview: ["admin", "overview"] as const,
    users: (f: object) => ["admin", "users", "list", f] as const,
    user: (id: string) => ["admin", "users", "detail", id] as const,
    subjects: ["admin", "subjects"] as const,
    topics: (subjectId: string) => ["admin", "topics", subjectId] as const,
    competencies: (topicId: string) => ["admin", "competencies", topicId] as const,
    questions: (f: object) => ["admin", "questions", "list", f] as const,
    question: (id: string) => ["admin", "questions", "detail", id] as const,
    exams: (f: object) => ["admin", "exams", "list", f] as const,
    exam: (id: string) => ["admin", "exams", "detail", id] as const,
    attempts: (f: object) => ["admin", "attempts", "list", f] as const,
    attempt: (id: string) => ["admin", "attempts", "detail", id] as const,
    xpConfig: ["admin", "xp-config"] as const,
    levels: ["admin", "levels"] as const,
    ranks: ["admin", "ranks"] as const,
    goals: ["admin", "goals"] as const,
    achievements: ["admin", "achievements"] as const,
    rewards: ["admin", "rewards"] as const,
    announcements: (f: object) => ["admin", "announcements", f] as const,
    auditLogs: (f: object) => ["admin", "audit-logs", f] as const,
    settings: ["admin", "settings"] as const,
    reports: (f: object) => ["admin", "reports", f] as const,
  },
};

export function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        gcTime: 24 * 60 * 60_000,
        refetchOnWindowFocus: false,
        networkMode: "offlineFirst",
        retry: (count, error) => {
          if (isApiError(error) && error.status >= 400 && error.status < 500) return false;
          return count < 2;
        },
      },
      mutations: { networkMode: "always", retry: false },
    },
  });
}
