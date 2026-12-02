import type { Metadata } from "next";
import { ExamBuilderScreen } from "@/features/admin/components/exams/exam-builder-screen";

export const metadata: Metadata = { title: "Exam Builder" };

export default function AdminExamBuilderPage() {
  return <ExamBuilderScreen />;
}
