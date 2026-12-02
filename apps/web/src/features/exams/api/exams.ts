"use client";

import { useQuery } from "@tanstack/react-query";
import type { ExamCard, ExamDetail, ExamMode, ExamModeSummary } from "@sulong/contracts";
import { api } from "@/shared/lib/api";
import { qk } from "@/shared/lib/query";

export function useExamModes() {
  return useQuery({
    queryKey: qk.modes,
    queryFn: ({ signal }) => api.get<ExamModeSummary[]>("/exams/modes", { signal }),
  });
}

export function useExams(mode: ExamMode) {
  return useQuery({
    queryKey: qk.exams(mode),
    queryFn: ({ signal }) => api.get<ExamCard[]>("/exams", { signal, query: { mode } }),
  });
}

export function useExam(id: string) {
  return useQuery({
    queryKey: qk.exam(id),
    queryFn: ({ signal }) => api.get<ExamDetail>(`/exams/${id}`, { signal }),
  });
}
