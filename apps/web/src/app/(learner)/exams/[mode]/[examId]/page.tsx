import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ExamOverviewScreen } from "@/features/exams/components/exam-overview-screen";
import { modeFromSlug } from "@/shared/content";

export const metadata: Metadata = { title: "Exam Overview" };

export default async function ExamOverviewPage({ params }: { params: Promise<{ mode: string; examId: string }> }) {
  const { mode, examId } = await params;
  if (!modeFromSlug(mode)) notFound();
  return <ExamOverviewScreen examId={examId} />;
}
