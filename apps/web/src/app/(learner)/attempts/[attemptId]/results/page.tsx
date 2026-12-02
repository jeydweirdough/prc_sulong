import type { Metadata } from "next";
import { ResultsScreen } from "@/features/results/components/results-screen";

export const metadata: Metadata = { title: "Exam Results" };

export default async function ResultsPage({ params }: { params: Promise<{ attemptId: string }> }) {
  const { attemptId } = await params;
  return <ResultsScreen attemptId={attemptId} />;
}
