import type { Metadata } from "next";
import { ReportsScreen } from "@/features/admin/components/reports/reports-screen";

export const metadata: Metadata = { title: "Reports & Analytics" };

export default function AdminReportsPage() {
  return <ReportsScreen />;
}
