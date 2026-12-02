import type { Metadata } from "next";
import { Suspense } from "react";
import { AnalyticsScreen } from "@/features/progress/components/analytics-screen";

export const metadata: Metadata = { title: "Progress" };

export default function AnalyticsPage() {
  return <Suspense><AnalyticsScreen /></Suspense>;
}
