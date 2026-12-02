import type { Metadata } from "next";
import { ExamResultsScreen } from "@/features/admin/components/exams/exam-results-screen";

export const metadata: Metadata = { title: "Exam Results" };

export default async function AdminExamResultsPage({ params }: { params: Promise<{ examId: string }> }) {
  const { examId } = await params;
  return <ExamResultsScreen examId={examId} />;
}
