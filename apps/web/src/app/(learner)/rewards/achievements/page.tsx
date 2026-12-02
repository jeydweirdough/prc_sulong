import type { Metadata } from "next";
import { Suspense } from "react";
import { AchievementsScreen } from "@/features/rewards/components/achievements-screen";

export const metadata: Metadata = { title: "Achievements" };

export default function AchievementsPage() {
  return <Suspense><AchievementsScreen /></Suspense>;
}
