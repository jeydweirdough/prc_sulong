import type { Metadata } from "next";
import { LeaderboardScreen } from "@/features/admin/components/motivation/leaderboard-screen";

export const metadata: Metadata = { title: "Leaderboard" };

export default function Page() {
  return <LeaderboardScreen />;
}
