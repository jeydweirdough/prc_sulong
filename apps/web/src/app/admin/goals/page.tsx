import type { Metadata } from "next";
import { GoalsScreen } from "@/features/admin/components/motivation/goals-screen";

export const metadata: Metadata = { title: "Goals" };

export default function Page() {
  return <GoalsScreen />;
}
