import type { Metadata } from "next";
import { Suspense } from "react";
import { GoalsScreen } from "@/features/progress/components/goals-screen";

export const metadata: Metadata = { title: "Goals" };

export default function GoalsPage() {
  return <Suspense><GoalsScreen /></Suspense>;
}
