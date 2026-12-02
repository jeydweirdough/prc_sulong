import type { Metadata } from "next";
import { LevelsScreen } from "@/features/admin/components/motivation/levels-screen";

export const metadata: Metadata = { title: "Levels" };

export default function Page() {
  return <LevelsScreen />;
}
