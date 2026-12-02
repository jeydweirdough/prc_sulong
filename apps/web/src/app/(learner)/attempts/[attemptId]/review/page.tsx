import type { Metadata } from "next";
import { AnswerReviewScreen } from "@/features/results/components/answer-review-screen";

export const metadata: Metadata = { title: "Answer Review" };

export default async function AnswerReviewPage({ params }: { params: Promise<{ attemptId: string }> }) {
  const { attemptId } = await params;
  return <AnswerReviewScreen attemptId={attemptId} />;
}
