import type { Metadata } from "next";
import { Suspense } from "react";
import { PracticeScreen } from "@/features/exams/components/practice-screen";

export const metadata: Metadata = { title: "Practice" };

export default function PracticePage() {
  return <Suspense><PracticeScreen /></Suspense>;
}
