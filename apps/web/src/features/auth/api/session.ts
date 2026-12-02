"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  ForgotPasswordRequest,
  ResetPasswordRequest,
  SignInRequest,
  SignUpRequest,
  User,
  UserResponse,
} from "@sulong/contracts";
import { api, isApiError } from "@/shared/lib/api";
import { qk } from "@/shared/lib/query";
import { clearOfflineData } from "@/shared/lib/offline/db";

/** The signed-in user, or `null` when there is no session. */
export function useSession() {
  return useQuery<User | null>({
    queryKey: qk.me,
    queryFn: async ({ signal }) => {
      try {
        const res = await api.get<UserResponse>("/auth/me", { signal });
        return res.user;
      } catch (e) {
        if (isApiError(e) && e.isUnauthenticated) return null;
        throw e;
      }
    },
    staleTime: 5 * 60_000,
  });
}

export function useSignIn() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: SignInRequest) => api.post<UserResponse>("/auth/sign-in", body),
    onSuccess: (res) => {
      qc.clear();
      qc.setQueryData(qk.me, res.user);
    },
  });
}

export function useSignUp() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: SignUpRequest) => api.post<UserResponse>("/auth/sign-up", body),
    onSuccess: (res) => {
      qc.clear();
      qc.setQueryData(qk.me, res.user);
    },
  });
}

export function useSignOut() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<void>("/auth/sign-out"),
    onSettled: async () => {
      api.resetCsrf();
      qc.clear();
      qc.setQueryData(qk.me, null);
      try {
        await clearOfflineData();
        if (typeof caches !== "undefined") await caches.delete("sulong-api");
      } catch {
        /* storage may be unavailable; nothing to clear */
      }
    },
  });
}

export function useVerifyEmail() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (token: string) => api.post<UserResponse>("/auth/verify-email", { token }),
    onSuccess: (res) => qc.setQueryData(qk.me, res.user),
  });
}

export function useResendVerification() {
  return useMutation({ mutationFn: () => api.post<void>("/auth/resend-verification") });
}

export function useForgotPassword() {
  return useMutation({ mutationFn: (body: ForgotPasswordRequest) => api.post<void>("/auth/forgot-password", body) });
}

export function useResetPassword() {
  return useMutation({ mutationFn: (body: ResetPasswordRequest) => api.post<void>("/auth/reset-password", body) });
}

/** Body for POST /me/password. Local until @sulong/contracts is regenerated. */
export interface ChangePasswordRequest {
  current_password: string;
  new_password: string;
}

/** POST /me/password → 204. The API keeps this session and signs out every other one. */
export function useChangePassword() {
  return useMutation({ mutationFn: (body: ChangePasswordRequest) => api.post<void>("/me/password", body) });
}

/** Where a signed-in user belongs (A01 rules). */
export function homeFor(user: User): string {
  if (user.role === "admin") return "/admin";
  if (!user.setup_completed) return "/setup";
  return "/home";
}
