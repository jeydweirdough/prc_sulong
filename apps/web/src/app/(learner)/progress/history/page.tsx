import type { Metadata } from "next";
import { Suspense } from "react";
import { HistoryScreen } from "@/features/progress/components/history-screen";

export const metadata: Metadata = { title: "Exam History" };

export default function HistoryPage() {
  return <Suspense><HistoryScreen /></Suspense>;
}
