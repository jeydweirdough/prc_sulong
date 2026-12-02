import type { Metadata } from "next";
import { AttemptDetailScreen } from "@/features/admin/components/exams/attempt-detail-screen";

export const metadata: Metadata = { title: "Attempt Detail" };

export default async function AdminAttemptPage({ params }: { params: Promise<{ attemptId: string }> }) {
  const { attemptId } = await params;
  return <AttemptDetailScreen attemptId={attemptId} />;
}
