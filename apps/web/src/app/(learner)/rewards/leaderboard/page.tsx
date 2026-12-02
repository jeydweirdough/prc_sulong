import type { Metadata } from "next";
import { Suspense } from "react";
import { LeaderboardScreen } from "@/features/rewards/components/leaderboard-screen";

export const metadata: Metadata = { title: "Leaderboard" };

export default function LeaderboardPage() {
  return <Suspense><LeaderboardScreen /></Suspense>;
}
