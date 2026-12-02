import type { Metadata } from "next";
import { Suspense } from "react";
import { OfflineRunner } from "@/features/offline/components/offline-runner";

export const metadata: Metadata = { title: "Offline Practice" };

export default async function OfflineRunnerPage({ params }: { params: Promise<{ examId: string }> }) {
  const { examId } = await params;
  return (
    <Suspense>
      <OfflineRunner examId={examId} />
    </Suspense>
  );
}
