import type { Metadata } from "next";
import { Suspense } from "react";
import { ReviewScreen } from "@/features/review/components/review-screen";

export const metadata: Metadata = { title: "Review" };

export default function ReviewPage() {
  return <Suspense><ReviewScreen /></Suspense>;
}
