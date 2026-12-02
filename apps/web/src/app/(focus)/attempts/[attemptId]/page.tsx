import type { Metadata } from "next";
import { ExaminationScreen } from "@/features/examination/components/examination-screen";

export const metadata: Metadata = { title: "Examination" };

export default async function ExaminationPage({ params }: { params: Promise<{ attemptId: string }> }) {
  const { attemptId } = await params;
  return <ExaminationScreen attemptId={attemptId} />;
}
