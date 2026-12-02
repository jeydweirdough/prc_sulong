import type { Metadata } from "next";
import { ExamSelectionScreen } from "@/features/exams/components/exam-selection-screen";

export const metadata: Metadata = { title: "Exam Selection" };

export default function ExamsPage() {
  return <ExamSelectionScreen />;
}
