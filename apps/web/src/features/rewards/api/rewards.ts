"use client";

import { useQuery } from "@tanstack/react-query";
import type { Achievement, Leaderboard, Reward } from "@sulong/contracts";
import { api } from "@/shared/lib/api";
import { qk } from "@/shared/lib/query";

export function useAchievements() {
  return useQuery({
    queryKey: qk.achievements,
    queryFn: ({ signal }) => api.get<Achievement[]>("/me/achievements", { signal }),
  });
}

export function useRewards() {
  return useQuery({
    queryKey: qk.rewards,
    queryFn: ({ signal }) => api.get<Reward[]>("/me/rewards", { signal }),
  });
}

export function useLeaderboard() {
  return useQuery({
    queryKey: qk.leaderboard,
    queryFn: ({ signal }) => api.get<Leaderboard>("/leaderboard", { signal }),
  });
}
