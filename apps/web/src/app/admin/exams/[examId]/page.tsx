import type { Metadata } from "next";
import { ExamSettingsScreen } from "@/features/admin/components/exams/exam-settings-screen";

export const metadata: Metadata = { title: "Exam Settings" };

export default async function AdminExamSettingsPage({ params }: { params: Promise<{ examId: string }> }) {
  const { examId } = await params;
  return <ExamSettingsScreen key={examId} examId={examId} />;
}
