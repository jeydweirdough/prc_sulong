import type { Metadata } from "next";
import { ExamOverviewScreen } from "@/features/exams/components/exam-overview-screen";

export const metadata: Metadata = { title: "Exam Overview" };

export default async function PracticeExamOverviewPage({ params }: { params: Promise<{ examId: string }> }) {
  const { examId } = await params;
  return <ExamOverviewScreen examId={examId} />;
}
