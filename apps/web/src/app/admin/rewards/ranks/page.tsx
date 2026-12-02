import type { Metadata } from "next";
import { RanksScreen } from "@/features/admin/components/motivation/ranks-screen";

export const metadata: Metadata = { title: "Ranks" };

export default function Page() {
  return <RanksScreen />;
}
