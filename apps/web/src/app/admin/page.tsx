import type { Metadata } from "next";
import { OverviewScreen } from "@/features/admin/components/overview/overview-screen";

export const metadata: Metadata = { title: "Overview" };

export default function AdminOverviewPage() {
  return <OverviewScreen />;
}
