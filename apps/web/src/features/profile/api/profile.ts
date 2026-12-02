"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Profile, ProfileUpdate, Specialization, User } from "@sulong/contracts";
import { api } from "@/shared/lib/api";
import { qk } from "@/shared/lib/query";

export function useProfile() {
  return useQuery({
    queryKey: qk.profile,
    queryFn: ({ signal }) => api.get<Profile>("/me/profile", { signal }),
    staleTime: 5 * 60_000,
  });
}

export function useSpecializations() {
  return useQuery({
    queryKey: qk.specializations,
    queryFn: ({ signal }) => api.get<Specialization[]>("/catalog/specializations", { signal }),
    staleTime: 60 * 60_000,
  });
}

/** PUT /me/profile. Sets setup_completed on first save, so the cached user is updated too. */
export function useUpdateProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: ProfileUpdate) => api.put<Profile>("/me/profile", body),
    onSuccess: (profile) => {
      qc.setQueryData(qk.profile, profile);
      qc.setQueryData<User | null>(qk.me, (u) => (u ? { ...u, setup_completed: true } : u));
      void qc.invalidateQueries({ queryKey: ["exams"] });
      void qc.invalidateQueries({ queryKey: qk.overview });
    },
  });
}

/** Builds the PUT body from the current profile with overrides. */
export function toUpdate(p: Profile, patch: Partial<ProfileUpdate> = {}): ProfileUpdate {
  return {
    level: p.level,
    specialization_id: p.specialization?.id ?? null,
    target_exam_date: p.target_exam_date,
    daily_goal_size: p.daily_goal_size,
    leaderboard_opt_in: p.leaderboard_opt_in,
    ...patch,
  };
}
