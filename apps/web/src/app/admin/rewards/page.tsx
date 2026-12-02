import type { Metadata } from "next";
import { CriteriaScreen } from "@/features/admin/components/motivation/criteria-screen";

export const metadata: Metadata = { title: "Rewards" };

export default function Page() {
  return <CriteriaScreen kind="rewards" />;
}
